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


function replaceExactly(source, before, after, occurrences, label) {
  const count = source.split(before).length - 1;
  if (count !== occurrences)
    throw new Error(`Review expo-live-activity before patching: unexpected ${label}.`);
  return source.split(before).join(after);
}

const liveActivityModule = path.join(
  __dirname,
  '..',
  'node_modules',
  'expo-live-activity',
  'ios',
  'ExpoLiveActivityModule.swift',
);
if (fs.existsSync(liveActivityModule)) {
  let source = fs.readFileSync(liveActivityModule, 'utf8');
  if (!source.includes('timerStartDate')) {
    source = replaceExactly(
      source,
      '    @Field\n    var imageName: String?',
      '    @Field\n    var timerStartDate: Double?\n\n    @Field\n    var imageName: String?',
      1,
      'live activity state shape',
    );
    source = replaceExactly(
      source,
      '          progress: state.progressBar?.progress\n        )',
      '          timerStartDateInMilliseconds: state.timerStartDate,\n          progress: state.progressBar?.progress\n        )',
      3,
      'live activity state construction',
    );
    fs.writeFileSync(liveActivityModule, source);
    console.log('Applied Outpost Live Activity elapsed-time state');
  }
}

for (const liveActivityTypes of [
  path.join(__dirname, '..', 'node_modules', 'expo-live-activity', 'src', 'index.ts'),
  path.join(__dirname, '..', 'node_modules', 'expo-live-activity', 'build', 'index.d.ts'),
]) {
  if (!fs.existsSync(liveActivityTypes)) continue;
  let source = fs.readFileSync(liveActivityTypes, 'utf8');
  if (!source.includes('timerStartDate')) {
    const declaration = source.includes('    progressBar?: ProgressBarType;')
      ? '    progressBar?: ProgressBarType;\n'
      : '  progressBar?: ProgressBarType\n';
    source = replaceExactly(
      source,
      declaration,
      declaration.trimEnd() + '\n' + (declaration.startsWith('    ') ? '    ' : '  ') + 'timerStartDate?: number' + (declaration.startsWith('    ') ? ';' : '') + '\n',
      1,
      'live activity TypeScript state shape',
    );
    fs.writeFileSync(liveActivityTypes, source);
    console.log('Applied Outpost Live Activity elapsed-time types');
  }
}

const liveActivityAttributes = path.join(
  __dirname,
  '..',
  'node_modules',
  'expo-live-activity',
  'ios',
  'LiveActivityAttributes.swift',
);
if (fs.existsSync(liveActivityAttributes)) {
  let source = fs.readFileSync(liveActivityAttributes, 'utf8');
  if (!source.includes('timerStartDateInMilliseconds')) {
    source = replaceExactly(
      source,
      '    var timerEndDateInMilliseconds: Double?\n',
      '    var timerEndDateInMilliseconds: Double?\n    var timerStartDateInMilliseconds: Double?\n',
      1,
      'live activity attribute shape',
    );
    fs.writeFileSync(liveActivityAttributes, source);
    console.log('Applied Outpost Live Activity elapsed-time attributes');
  }
}

const liveActivityHelpers = path.join(
  __dirname,
  '..',
  'node_modules',
  'expo-live-activity',
  'ios',
  'Helpers.swift',
);
if (fs.existsSync(liveActivityHelpers)) {
  const original = fs.readFileSync(liveActivityHelpers, 'utf8');
  if (original.includes('group.expoLiveActivity.sharedData')) {
    fs.writeFileSync(
      liveActivityHelpers,
      original.split('group.expoLiveActivity.sharedData').join('group.app.outpost.valorant'),
    );
    console.log('Applied Outpost Live Activity image cache group');
  }
  const stock = fs.readFileSync(liveActivityHelpers, 'utf8');
  if (!stock.includes('stableRemoteImageHash')) {
    if (!stock.includes('let filename = UUID().uuidString + ".png"'))
      throw new Error('Review expo-live-activity before patching: unexpected remote image helper.');
    const patched = `func stableRemoteImageHash(_ string: String) -> String {
  var hash: UInt64 = 14695981039346656037
  for byte in string.utf8 {
    hash = (hash ^ UInt64(byte)) &* 1099511628211
  }
  return String(hash, radix: 16)
}

func resolveImage(from string: String) async throws -> String {
  if let url = URL(string: string), url.scheme?.hasPrefix("http") == true,
     let container = FileManager.default.containerURL(
       forSecurityApplicationGroupIdentifier: "group.app.outpost.valorant"
     )
  {
    let filename = "outpost-remote-" + stableRemoteImageHash(string) + ".png"
    let fileURL = container.appendingPathComponent(filename)
    if FileManager.default.fileExists(atPath: fileURL.path) {
      return fileURL.lastPathComponent
    }
    let data = try await Data.download(from: url)
    try data.write(to: fileURL, options: .atomic)
    return fileURL.lastPathComponent
  } else {
    return string
  }
}
`;
    fs.writeFileSync(liveActivityHelpers, patched);
    console.log('Applied stable Live Activity remote image cache');
  }
}

const liveActivityImage = path.join(
  __dirname,
  '..',
  'node_modules',
  'expo-live-activity',
  'ios-files',
  'Image+dynamic.swift',
);
if (fs.existsSync(liveActivityImage)) {
  const source = fs.readFileSync(liveActivityImage, 'utf8');
  if (source.includes('group.expoLiveActivity.sharedData')) {
    fs.writeFileSync(
      liveActivityImage,
      source.split('group.expoLiveActivity.sharedData').join('group.app.outpost.valorant'),
    );
    console.log('Applied Outpost Live Activity shared image group');
  } else if (!source.includes('group.app.outpost.valorant')) {
    throw new Error('Review expo-live-activity before patching: unexpected shared image group.');
  }
}

const liveActivityView = path.join(
  __dirname,
  '..',
  'node_modules',
  'expo-live-activity',
  'ios-files',
  'LiveActivityView.swift',
);
if (fs.existsSync(liveActivityView)) {
  let source = fs.readFileSync(liveActivityView, 'utf8');
  if (!source.includes('timerStartDateInMilliseconds')) {
    source = replaceExactly(
      source,
      `            if let subtitle = contentState.subtitle {
              Text(subtitle)
                .font(.title3)
                .modifier(ConditionalForegroundViewModifier(color: attributes.subtitleColor))
            }
`,
      `            if let subtitle = contentState.subtitle {
              Text(subtitle)
                .font(.title3)
                .modifier(ConditionalForegroundViewModifier(color: attributes.subtitleColor))
            }

            if let endDate = contentState.timerEndDateInMilliseconds {
              Text(Date(timeIntervalSince1970: endDate / 1000), style: .timer)
                .font(.caption)
                .fontWeight(.semibold)
                .monospacedDigit()
                .foregroundStyle(.white.opacity(0.78))
            } else if let startDate = contentState.timerStartDateInMilliseconds {
              HStack(spacing: 4) {
                Image(systemName: "timer")
                  .font(.caption2)
                Text(Date(timeIntervalSince1970: startDate / 1000), style: .timer)
                  .font(.caption)
                  .fontWeight(.semibold)
                  .monospacedDigit()
              }
              .foregroundStyle(.white.opacity(0.78))
            }
`,
      1,
      'lock-screen timer insertion point',
    );
    fs.writeFileSync(liveActivityView, source);
    console.log('Applied Outpost Live Activity lock-screen timer');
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
