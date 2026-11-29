import React from 'react';
import { View,ActivityIndicator,Modal } from 'react-native';
import styles from './styels';

import { useAppTheme } from '../../../core/theme';

interface Props {
    visible: boolean;
}

const AppLoader: React.FC<Props> =({
    visible,
}) => {
    const {theme} = useAppTheme();

    return(
        <Modal
        transparent
        visible={visible}
        animationType='fade'>
            <View style={styles.overlay}>
                <View style={[
                    styles.loaderContainer,{backgroundColor: theme.colors.card}
                ]}>
                    <ActivityIndicator
                        size="large"
                        color={theme.colors.primary}
                    />
                </View>
            </View> 
        </Modal>
    )
}

export default AppLoader;