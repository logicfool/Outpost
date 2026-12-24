const fs = require('node:fs');
const path = require('node:path');

const gradle = path.join(
  __dirname,
  '..',
  'node_modules',
  '@react-native-cookies',
  'cookies',
  'android',
  'build.gradle',
);
if (fs.existsSync(gradle)) {
  const source = fs.readFileSync(gradle, 'utf8');
  const patched = source.replace(/\bjcenter\(\)/g, 'mavenCentral()');
  if (patched !== source) {
    fs.writeFileSync(gradle, patched);
    console.log('Patched jcenter() in @react-native-cookies/cookies');
  }
}

const tcp = path.join(
  __dirname,
  '..',
  'node_modules',
  'react-native-tcp-socket',
  'android',
  'src',
  'main',
  'java',
  'com',
  'asterinet',
  'react',
  'tcpsocket',
  'TcpSocketClient.java',
);
if (fs.existsSync(tcp)) {
  let source = fs.readFileSync(tcp, 'utf8');
  if (!source.includes('OUTPOST_TLS_HOST_VERIFICATION')) {
    const before = `        if (tlsOptions != null) {
            SSLSocketFactory ssf = getSSLSocketFactory(context, tlsOptions);
            socket = ssf.createSocket();
            ((SSLSocket) socket).setUseClientMode(true);
        } else {
            socket = new Socket();
        }`;
    const handshake =
      '        if (socket instanceof SSLSocket) ((SSLSocket) socket).startHandshake();';
    if (!source.includes(before) || !source.includes(handshake))
      throw new Error(
        'Review Android TLS hostname verification before building with the changed socket dependency.',
      );
    source = source.replace(before, '        socket = new Socket();');
    source = source.replace(
      handshake,
      `        if (tlsOptions != null) {
            // OUTPOST_TLS_HOST_VERIFICATION: DNS identity and SNI, not just chain trust.
            SSLSocketFactory ssf = getSSLSocketFactory(context, tlsOptions);
            SSLSocket tlsSocket = (SSLSocket) ssf.createSocket(socket, address, port, true);
            tlsSocket.setUseClientMode(true);
            javax.net.ssl.SSLParameters parameters = tlsSocket.getSSLParameters();
            parameters.setEndpointIdentificationAlgorithm("HTTPS");
            tlsSocket.setSSLParameters(parameters);
            socket = tlsSocket;
            tlsSocket.startHandshake();
        }`,
    );
    fs.writeFileSync(tcp, source);
    console.log('Applied Android TLS peer-host verification');
  }
}

const webview = path.join(
  __dirname,
  '..',
  'node_modules',
  'react-native-webview',
  'apple',
  'RNCWebViewImpl.m',
);
if (fs.existsSync(webview)) {
  const { patchWebViewSource } = require('./patch-webview-source.cjs');
  const original = fs.readFileSync(webview, 'utf8'),
    patched = patchWebViewSource(original);
  if (patched !== original) {
    fs.writeFileSync(webview, patched);
    console.log('Applied iOS WebView file-scheme guard');
  }
}

// Replace the stock Live Activity widget layout with the Outpost scoreboard layout:
// allied score on the left, enemy score on the right, round context and progress below.
const liveActivityWidget = path.join(
  __dirname,
  '..',
  'node_modules',
  'expo-live-activity',
  'ios-files',
  'LiveActivityWidget.swift',
);
const liveActivityCustom = path.join(__dirname, 'live-activity', 'LiveActivityWidget.swift');
if (fs.existsSync(liveActivityWidget) && fs.existsSync(liveActivityCustom)) {
  const custom = fs.readFileSync(liveActivityCustom, 'utf8');
  if (fs.readFileSync(liveActivityWidget, 'utf8') !== custom) {
    const stock = fs.readFileSync(liveActivityWidget, 'utf8');
    if (!stock.includes('scoreParts') && !stock.includes('DynamicIslandExpandedRegion(.leading'))
      throw new Error(
        'Review expo-live-activity before patching: unexpected upstream widget layout.',
      );
    fs.writeFileSync(liveActivityWidget, custom);
    console.log('Applied Outpost Live Activity scoreboard layout');
  }
}
