import React from 'react';
import {
    Modal,
    StyleSheet,
    View,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
} from 'react-native';
import { useAppTheme } from '../../../core/theme';

interface Props {
    visible: boolean;
    onClose: () => void;
    title?: string;
    children: React.ReactNode;
}

const CustomModal: React.FC<Props> = ({
    visible,
    onClose,
    title,
    children,
}) => {
    const { theme } = useAppTheme();

    return (
        <Modal
            transparent
            visible={visible}
            animationType="fade"
            onRequestClose={onClose}>
            <TouchableWithoutFeedback onPress={onClose}>
                <View style={styles.overlay}>
                    <TouchableWithoutFeedback>
                        <View
                            style={[
                                styles.modalContent,
                                {
                                    backgroundColor: theme.colors.card,
                                    borderColor: theme.colors.border,
                                },
                            ]}>
                            {title && (
                                <View style={styles.header}>
                                    <Text style={[styles.title, { color: theme.colors.text }]}>
                                        {title}
                                    </Text>
                                    <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                                        <Text style={[styles.closeText, { color: theme.colors.subText }]}>
                                            ✕
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                            <View style={styles.body}>
                                {children}
                            </View>
                        </View>
                    </TouchableWithoutFeedback>
                </View>
            </TouchableWithoutFeedback>
        </Modal>
    );
};

export default CustomModal;

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    modalContent: {
        width: '100%',
        borderRadius: 20,
        borderWidth: 1,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 10,
        elevation: 5,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 20,
        paddingBottom: 10,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
    },
    closeButton: {
        padding: 4,
    },
    closeText: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    body: {
        padding: 20,
    },
});
