import React, { useState, useEffect } from 'react';
import {
    StyleSheet,
    View,
    Text,
    SafeAreaView,
    TouchableOpacity,
    FlatList,
    ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAppTheme } from '../core/theme';

interface LiveLog {
    id: string;
    employeeName: string;
    employeeId: string;
    type: 'IN' | 'OUT';
    timestamp: string;
    device: string;
    method: 'Face ID' | 'Fingerprint' | 'RFID Card';
}

const INITIAL_LOGS: LiveLog[] = [
    { id: '101', employeeName: 'Amit Sharma', employeeId: 'EMP-002', type: 'IN', timestamp: '15:42:10', device: 'Main Gate Terminal 1', method: 'Face ID' },
    { id: '102', employeeName: 'Neha Gupta', employeeId: 'EMP-008', type: 'IN', timestamp: '15:40:02', device: 'HR Wing Terminal', method: 'Fingerprint' },
    { id: '103', employeeName: 'Rohan Verma', employeeId: 'EMP-004', type: 'OUT', timestamp: '15:37:15', device: 'Main Gate Terminal 2', method: 'RFID Card' },
    { id: '104', employeeName: 'John Doe', employeeId: 'EMP-001', type: 'IN', timestamp: '15:30:45', device: 'Main Gate Terminal 1', method: 'Fingerprint' },
    { id: '105', employeeName: 'Lisa Ray', employeeId: 'EMP-006', type: 'IN', timestamp: '15:15:20', device: 'Support Desk Reader', method: 'Fingerprint' },
];

const MOCK_NAMES = ['Vikram Singh', 'Sara Khan', 'Priya Iyer', 'Kabir Mehta', 'Arjun Das'];
const MOCK_IDS = ['EMP-005', 'EMP-003', 'EMP-010', 'EMP-007', 'EMP-009'];
const MOCK_DEVICES = ['Main Gate Terminal 1', 'Main Gate Terminal 2', 'Engineering Bay Reader', 'HR Wing Terminal'];
const MOCK_METHODS: ('Face ID' | 'Fingerprint' | 'RFID Card')[] = ['Face ID', 'Fingerprint', 'RFID Card'];

const LiveAttendanceScreen: React.FC = () => {
    const { theme } = useAppTheme();
    const navigation = useNavigation();
    const [logs, setLogs] = useState<LiveLog[]>(INITIAL_LOGS);
    const [pulsing, setPulsing] = useState(true);

    // Make the telemetry status indicator blink/pulse periodically
    useEffect(() => {
        const interval = setInterval(() => {
            setPulsing((prev) => !prev);
        }, 1000);
        return () => clearInterval(interval);
    }, []);

    const simulateNewPunch = () => {
        const randomIndex = Math.floor(Math.random() * MOCK_NAMES.length);
        const now = new Date();
        const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

        const newLog: LiveLog = {
            id: String(Date.now()),
            employeeName: MOCK_NAMES[randomIndex],
            employeeId: MOCK_IDS[randomIndex],
            type: Math.random() > 0.4 ? 'IN' : 'OUT',
            timestamp: timeStr,
            device: MOCK_DEVICES[Math.floor(Math.random() * MOCK_DEVICES.length)],
            method: MOCK_METHODS[Math.floor(Math.random() * MOCK_METHODS.length)],
        };

        setLogs((prev) => [newLog, ...prev]);
    };

    const renderLogCard = ({ item }: { item: LiveLog }) => (
        <View style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            <View style={styles.cardHeader}>
                <View style={styles.userSection}>
                    <Text style={[styles.userName, { color: theme.colors.text }]}>{item.employeeName}</Text>
                    <Text style={[styles.userId, { color: theme.colors.subText }]}>{item.employeeId}</Text>
                </View>
                <View style={[styles.typeBadge, { backgroundColor: item.type === 'IN' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)' }]}>
                    <Text style={[styles.typeText, { color: item.type === 'IN' ? '#10B981' : '#EF4444' }]}>
                        {item.type}
                    </Text>
                </View>
            </View>

            <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

            <View style={styles.detailsSection}>
                <View style={styles.detailRow}>
                    <Text style={[styles.detailLabel, { color: theme.colors.subText }]}>Time:</Text>
                    <Text style={[styles.detailValue, { color: theme.colors.text }]}>{item.timestamp}</Text>
                </View>
                <View style={styles.detailRow}>
                    <Text style={[styles.detailLabel, { color: theme.colors.subText }]}>Device:</Text>
                    <Text style={[styles.detailValue, { color: theme.colors.text }]} numberOfLines={1}>{item.device}</Text>
                </View>
                <View style={styles.detailRow}>
                    <Text style={[styles.detailLabel, { color: theme.colors.subText }]}>Method:</Text>
                    <Text style={[styles.detailValue, { color: theme.colors.text }]}>🔑 {item.method}</Text>
                </View>
            </View>
        </View>
    );

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Text style={{ fontSize: 20, color: theme.colors.primary }}>←</Text>
                </TouchableOpacity>
                <View style={styles.headerTitleContainer}>
                    <Text style={[styles.headerTitle, { color: theme.colors.text }]}>Live Stream</Text>
                    <Text style={[styles.headerSubtitle, { color: theme.colors.subText }]}>Biometric punch updates</Text>
                </View>
            </View>

            {/* Server Status Telemetry */}
            <View style={[styles.telemetryCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                <View style={styles.telemetryLeft}>
                    <View style={[styles.pulseDot, { backgroundColor: '#10B981', opacity: pulsing ? 1 : 0.4 }]} />
                    <View style={styles.statusInfo}>
                        <Text style={[styles.statusTitle, { color: theme.colors.text }]}>eSSL Server Online</Text>
                        <Text style={[styles.statusSubtitle, { color: theme.colors.subText }]}>Receiving telemetry logs...</Text>
                    </View>
                </View>
                <ActivityIndicator size="small" color={theme.colors.primary} />
            </View>

            {/* Simulate Punch Button */}
            <TouchableOpacity style={[styles.simulateBtn, { backgroundColor: theme.colors.primary }]} onPress={simulateNewPunch}>
                <Text style={styles.simulateBtnText}>⚡ Simulate New Punch</Text>
            </TouchableOpacity>

            {/* Feed List */}
            <FlatList
                data={logs}
                keyExtractor={(item) => item.id}
                renderItem={renderLogCard}
                contentContainerStyle={styles.listContent}
                ListHeaderComponent={
                    <Text style={[styles.feedTitle, { color: theme.colors.text }]}>Realtime Punch Logs</Text>
                }
            />
        </SafeAreaView>
    );
};

export default LiveAttendanceScreen;

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 14,
    },
    backButton: {
        padding: 8,
        marginRight: 12,
    },
    headerTitleContainer: {
        flex: 1,
    },
    headerTitle: {
        fontSize: 22,
        fontWeight: '700',
    },
    headerSubtitle: {
        fontSize: 12,
        fontWeight: '500',
        marginTop: 1,
    },
    telemetryCard: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginHorizontal: 20,
        marginTop: 8,
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
    },
    telemetryLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    pulseDot: {
        width: 12,
        height: 12,
        borderRadius: 6,
        marginRight: 12,
    },
    statusInfo: {
        justifyContent: 'center',
    },
    statusTitle: {
        fontSize: 14,
        fontWeight: '700',
    },
    statusSubtitle: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 1,
    },
    simulateBtn: {
        marginHorizontal: 20,
        marginTop: 16,
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 2,
    },
    simulateBtnText: {
        color: '#FFFFFF',
        fontWeight: '700',
        fontSize: 14,
    },
    feedTitle: {
        fontSize: 16,
        fontWeight: '700',
        marginTop: 8,
        marginBottom: 16,
    },
    listContent: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 32,
    },
    card: {
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        borderWidth: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.03,
        shadowRadius: 4,
        elevation: 1,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    userSection: {
        flex: 1,
    },
    userName: {
        fontSize: 16,
        fontWeight: '700',
    },
    userId: {
        fontSize: 12,
        fontWeight: '500',
        marginTop: 1,
    },
    typeBadge: {
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 8,
    },
    typeText: {
        fontSize: 12,
        fontWeight: '800',
    },
    divider: {
        height: 1,
        marginVertical: 12,
    },
    detailsSection: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    detailRow: {
        alignItems: 'flex-start',
        flex: 1,
        paddingRight: 4,
    },
    detailLabel: {
        fontSize: 10,
        fontWeight: '600',
    },
    detailValue: {
        fontSize: 12,
        fontWeight: '700',
        marginTop: 2,
    },
});
