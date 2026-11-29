import React from 'react';
import { View, Text, ToastAndroid, Platform, Alert } from 'react-native';

export const Toastmessage = message => {
  if (Platform.OS === 'android') {
    ToastAndroid.show(message, ToastAndroid.SHORT);
  } else {
    Alert.alert(message);
  }
};

export const IP = 'http://192.168.1.33:5012/api/';
export const IPp = 'http://103.143.108.29:5012/api/';
export const IMAGEIP = 'http://192.168.1.33:5012';

export const IMAGEIPP = 'http://103.143.108.29:5012';

export const IPP = 'http://testing.scoto.in:5010/api/';

export const IPIMAGE = 'https://testing.scoto.in/';
