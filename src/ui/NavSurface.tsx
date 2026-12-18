import React from 'react';
import { View, type ViewProps, type ViewStyle } from 'react-native';

type NavSurfaceProps = ViewProps & { glassRadius?: number; glassStyle?: ViewStyle };

export function useNavGlass(): boolean {
  return false;
}

export function nativeGlassAvailable(): boolean {
  return false;
}

export function NavSurface({ glassRadius: _glassRadius, glassStyle: _glassStyle, ...props }: NavSurfaceProps) {
  return <View {...props} />;
}
