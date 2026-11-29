import React from 'react';
import {
    StyleSheet,
    View,
    Text,
    TextInput,
    KeyboardTypeOptions,
} from 'react-native';
import { useAppTheme } from '../../../core/theme';

interface Props {
    label?: string;
    value: string;
    placeholder?: string;
    onChangeText: (text: string) => void;
    secureTextEntry?: boolean;
    keyboardType?: KeyboardTypeOptions;
    maxLength?: number;
    icon?: string;
    error?: string;
}

const CustomInput: React.FC<Props> = ({
    label,
    value,
    placeholder,
    onChangeText,
    secureTextEntry = false,
    keyboardType = 'default',
    maxLength,
    icon,
    error,
}) => {
    const { theme } = useAppTheme();

    return (
        <View style={styles.container}>
            {label && (
                <Text style={[styles.label, { color: theme.colors.text }]}>
                    {label}
                </Text>
            )}

            <View
                style={[
                    styles.inputContainer,
                    {
                        borderColor: error ? theme.colors.error : theme.colors.border,
                        backgroundColor: theme.colors.inputBackground,
                    },
                ]}>
                {icon && (
                    <Text style={[styles.iconText, { color: theme.colors.subText }]}>
                        {icon}
                    </Text>
                )}

                <TextInput
                    value={value}
                    placeholder={placeholder}
                    onChangeText={onChangeText}
                    secureTextEntry={secureTextEntry}
                    keyboardType={keyboardType}
                    maxLength={maxLength}
                    placeholderTextColor={theme.colors.subText}
                    style={[
                        styles.input,
                        {
                            color: theme.colors.text,
                        },
                    ]}
                />
            </View>

            {error && (
                <Text style={[styles.errorText, { color: theme.colors.error }]}>
                    {error}
                </Text>
            )}
        </View>
    );
};

export default CustomInput;

const styles = StyleSheet.create({
    container: {
        marginTop: 16,
        width: '100%',
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 8,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 12,
        overflow: 'hidden',
        paddingHorizontal: 12,
    },
    iconText: {
        fontSize: 18,
        marginRight: 8,
    },
    input: {
        flex: 1,
        paddingVertical: 14,
        fontSize: 15,
    },
    errorText: {
        fontSize: 12,
        marginTop: 4,
        fontWeight: '500',
    },
});
