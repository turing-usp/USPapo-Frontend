/// <reference types="jest" />
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://supabase.test';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon';
jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: { isRecognitionAvailable: () => false, requestPermissionsAsync: async () => ({ granted: false }), start: jest.fn(), stop: jest.fn() },
  useSpeechRecognitionEvent: jest.fn(),
}));
// The module registers listeners when it loads, which Expo Go-less jest cannot do.
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(), setNotificationChannelAsync: jest.fn(), AndroidImportance: { HIGH: 4 },
  getPermissionsAsync: async () => ({ status: 'denied' }), requestPermissionsAsync: async () => ({ status: 'denied' }),
  getExpoPushTokenAsync: async () => ({ data: 'token' }), useLastNotificationResponse: () => null,
}));
// Reanimated's native side (worklets) does not exist under jest: its own mock stands in.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
