import React from 'react';

import {
  View,
} from 'react-native';

import styles from './styles';

import {
  useAppTheme,
} from '../../../core/theme';

interface Props {
  children: React.ReactNode;
}

const AppCard: React.FC<Props> = ({
  children,
}) => {

  const { theme } =
    useAppTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor:
            theme.colors.card,
        },
      ]}>
      {children}
    </View>
  );
};

export default AppCard;