import React from 'react';
import { StyleSheet, Text, View, Image } from 'react-native';

interface Props {
    name: string;
    size?: number;
    color?: string;
    backgroundColor?: string;
    style?: any;
}

const ICON_ASSETS: Record<string, any> = {
    employee: require('../../assets/icons/employee.png'),
    live: require('../../assets/icons/live.png'),
    today: require('../../assets/icons/today.png'),
    monthly: require('../../assets/icons/monthly.png'),
    late: require('../../assets/icons/late.png'),
    exit: require('../../assets/icons/exit.png'),
    absent: require('../../assets/icons/absent.png'),
    machine: require('../../assets/icons/machine.png'),
    download: require('../../assets/icons/download.png'),
    settings: require('../../assets/icons/settings.png'),
    back: require('../../assets/icons/back.png'),
    admin: require('../../assets/icons/admin.png'),
    sync: require('../../assets/icons/sync.png'),
    search: require('../../assets/icons/search.png'),
    info: require('../../assets/icons/info.png'),
    alert: require('../../assets/icons/alert.png'),
    phone: require('../../assets/icons/phone.png'),
    msg: require('../../assets/icons/msg.png'),
    success: require('../../assets/icons/success.png'),
    logout: require('../../assets/icons/logout.png'),
    calendar: require('../../assets/icons/calendar.png'),
    check: require('../../assets/icons/check.png'),
    sun: require('../../assets/icons/sun.png'),
    moon: require('../../assets/icons/moon.png'),
    fingerprint: require('../../assets/icons/fingerprint.png'),
    user: require('../../assets/icons/user.png'),
    lock: require('../../assets/icons/lock.png'),
    users: require('../../assets/icons/users.png'),
    early: require('../../assets/icons/early.png'),
    power: require('../../assets/icons/power.png'),
    'arrow-right': require('../../assets/icons/arrow-right.png'),
    bell: require('../../assets/icons/bell.png'),
    checkmark: require('../../assets/icons/checkmark.png'),
    pdf: require('../../assets/icons/pdf.png'),
    excel: require('../../assets/icons/excel.png'),
    close: require('../../assets/icons/close.png'),
    mail: require('../../assets/icons/mail.png'),
    chat: require('../../assets/icons/msg.png'),
};

const GLYPH_MAP: Record<string, string> = {
    mic: '🎙️',
    'mic-off': '🔇',
    speaker: '🔊',
    volume: '🔊',
    stop: '⏹️',
    send: '➤',
    sparkles: '✨',
    trash: '🗑️',
    audio: '🎧',
    waveform: '〰️',
    record: '🔴',
};

const AppIcon: React.FC<Props> = ({
    name,
    size = 24,
    color,
    backgroundColor,
    style,
}) => {
    const source = ICON_ASSETS[name];

    if (!source) {
        const glyph = GLYPH_MAP[name];
        return (
            <View
                style={[
                    styles.container,
                    { width: size, height: size },
                    backgroundColor ? { backgroundColor } : null,
                    style,
                ]}>
                <Text style={{ fontSize: size * 0.75, color: color || '#000000', textAlign: 'center' }}>
                    {glyph || '❓'}
                </Text>
            </View>
        );
    }

    return (
        <View
            style={[
                styles.container,
                { width: size, height: size },
                backgroundColor ? { backgroundColor } : null,
                style,
            ]}>
            <Image
                source={source}
                style={{
                    width: size,
                    height: size,
                    tintColor: color || '#000000',
                }}
                resizeMode="contain"
            />
        </View>
    );
};

export default AppIcon;

const styles = StyleSheet.create({
    container: {
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 8,
    },
});
