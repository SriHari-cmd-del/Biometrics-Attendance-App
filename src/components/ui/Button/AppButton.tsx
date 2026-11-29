import React from "react";

import { TouchableOpacity,Text,ActivityIndicator } from "react-native";

import styles from "../Button/styles";

interface Props {
    title: string;
    onPress: () => void;
    loading?: boolean;
    disabled?: boolean;
    testID?: string;
}

const AppButton = ({
    title,
    onPress,
    loading,
    disabled,
    testID,
}: Props) => {
    return (
        <TouchableOpacity
            style={[
                styles.button,
                disabled && styles.disabledButton,
            ]}
            onPress={onPress}
            disabled={disabled || loading}
            testID={testID}>
            {loading ? (
                <ActivityIndicator color={"#FFFFFF"} />
            ) : (
                <Text style={styles.buttonText}>
                    {title}
                </Text>
            )}
        </TouchableOpacity>
    );
};

export default AppButton;