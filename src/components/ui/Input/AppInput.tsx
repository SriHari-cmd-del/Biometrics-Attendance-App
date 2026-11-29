import React from 'react';

import {
    View,
    Text,
    TextInput,
    KeyboardTypeOptions,
} from 'react-native';

import styles from './styles';

import {
    useAppTheme,
} from '../../../core/theme';
import Icon from '../AppIcon';

interface Props {
    label?: string;
    value: string;
    placeholder?: string;
    onChangeText: (
        text: string,
    ) => void;
    keyboardType?: KeyboardTypeOptions;
    maxLength?: number;
    secureTextEntry?: boolean;
    iconName?: string;
}

const AppInput: React.FC<Props> = ({
    label,
    value,
    placeholder,
    onChangeText,
    keyboardType = 'default',
    maxLength,
    secureTextEntry = false,
    iconName,
}) => {

    const { theme } =
        useAppTheme();

    return (
        <View style={styles.container}>

            {label && (
                <Text
                    style={[
                        styles.label,
                        {
                            color: theme.colors.text,
                        },
                    ]}>
                    {label}
                </Text>
            )}

            <View
                style={[
                    styles.inputContainer,
                    {
                        borderColor:
                            theme.colors.border,

                        backgroundColor:
                            theme.colors.inputBackground,
                    },
                ]}>

                {keyboardType === 'phone-pad' ? (
                    <Text
                        style={[
                            styles.countryCode,
                            {
                                color: theme.colors.text,
                            },
                        ]}>
                        +91
                    </Text>
                ) : iconName ? (
                    <View style={{ paddingLeft: 18, justifyContent: 'center' }}>
                        <Icon name={iconName} color={theme.colors.subText} size={20} />
                    </View>
                ) : (
                    <View style={{ width: 18 }} />
                )}

                <TextInput
                    testID="mobile-input"
                    value={value}
                    placeholder={placeholder}
                    onChangeText={
                        onChangeText
                    }
                    keyboardType={
                        keyboardType
                    }
                    maxLength={maxLength}
                    secureTextEntry={secureTextEntry}
                    placeholderTextColor={
                        theme.colors.subText
                    }
                    style={[
                        styles.input,
                        {
                            color: theme.colors.text,
                        },
                    ]}
                />
            </View>
        </View>
    );
};

export default AppInput;