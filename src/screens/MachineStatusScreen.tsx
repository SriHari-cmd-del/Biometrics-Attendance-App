import React, { useState } from 'react';
import {
    StyleSheet,
    View,
    Text,
    SafeAreaView,
    TouchableOpacity,
    FlatList,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAppTheme } from '../core/theme';

interface Machine {
    id: string;
    name: string;
    ip: string;
    status: 'Online' | 'Offline';
    serial: string;
    lastSync: string;
    location: string;
}

const INITIAL_MACHINES: Machine[] = [
    { id: '1', name: 'ESSL iFace990', ip: '192.168.0.101', status: 'Online', serial: 'ESSL990-202611A', lastSync: '10 mins ago', location: 'Main Entrance Gate 1' },
    { id: '2', name: 'ESSL iFace990', ip: '192.168.0.102', status: 'Online', serial: 'ESSL990-202611B', lastSync: '12 mins ago', location: 'Main Entrance Gate 2' },
    { id: '3', name: 'ESSL K40 Pro', ip: '192.168.0.105', status: 'Online', serial: 'ESSLK40-202642C', lastSync: '1 hour ago', location: 'Engineering Wing Bay' },
    { id: '4', name: 'ESSL X990', ip: '192.168.0.110', status: 'Offline', serial: 'ESSLX99-202685D', lastSync: '1 day ago', location: 'HR Wing Door' },
];

const MachineStatusScreen: React.FC = () => {
    const { theme } = useAppTheme();
    const navigation = useNavigation();
    const [machines, setMachines] = useState<Machine[]>(INITIAL_MACHINES);
    const [syncingId, setSyncingId] = useState<string | null>(null);

    const handlePing = (ip: string) => {
        Alert.alert('Ping Result', `Successfully pinged machine at ${ip}.\nLatency: 28ms.`);
    };

    const handleSync = (machineId: string) => {
        setSyncingId(machineId);

        // Simulate synchronization delay
        setTimeout(() => {
            setMachines((prev) =>
                prev.map((m) =>
                    m.id === machineId
                        ? { ...m, lastSync: 'Just Now', status: 'Online' }
                        : m
                )
            );
            setSyncingId(null);
            Alert.alert('Sync Successful', 'Successfully pulled 14 new punch logs.');
        }, 1500);
    };

    const renderMachineCard = ({ item }: { item: Machine }) => {
        const isSyncing = syncingId === item.id;

        return (
            <View style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                <View style={styles.cardHeader}>
                    <View style={styles.titleSec}>
                        <Text style={[styles.machName, { color: theme.colors.text }]}>{item.name}</Text>
                        <Text style={[styles.machLoc, { color: theme.colors.subText }]}>{item.location}</Text>
                    </View>
                    <View style={[styles.statusWrapper, { backgroundColor: item.status === 'Online' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)' }]}>
                        <View style={[styles.statusDot, { backgroundColor: item.status === 'Online' ? '#10B981' : '#EF4444' }]} />
                        <Text style={[styles.statusTxt, { color: item.status === 'Online' ? '#10B981' : '#EF4444' }]}>
                            {item.status}
                        </Text>
                    </View>
                </View>

                <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

                <View style={styles.detailsRow}>
                    <View style={styles.detailCol}>
                        <Text style={[styles.detailLabel, { color: theme.colors.subText }]}>IP ADDRESS</Text>
                        <Text style={[styles.detailValue, { color: theme.colors.text }]}>{item.ip}</Text>
                    </View>
                    <View style={styles.detailCol}>
                        <Text style={[styles.detailLabel, { color: theme.colors.subText }]}>SERIAL NO</Text>
                        <Text style={[styles.detailValue, { color: theme.colors.text }]}>{item.serial}</Text>
                    </View>
                    <View style={styles.detailCol}>
                        <Text style={[styles.detailLabel, { color: theme.colors.subText }]}>LAST SYNC</Text>
                        <Text style={[styles.detailValue, { color: theme.colors.text }]}>{item.lastSync}</Text>
                    </View>
                </View>

                <View style={styles.actionsRow}>
                    <TouchableOpacity
                        style={[styles.actionBtn, { borderColor: theme.colors.border }]}
                        onPress={() => handlePing(item.ip)}>
                        <Text style={[styles.actionText, { color: theme.colors.primary }]}>📡 Ping Ping</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: theme.colors.primary, borderStyle: 'solid', borderColor: theme.colors.primary, marginLeft: 10 }]}
                        onPress={() => handleSync(item.id)}
                        disabled={isSyncing}>
                        {isSyncing ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                            <Text style={[styles.actionText, { color: '#FFFFFF' }]}>🔄 Sync Logs</Text>
                        )}
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Text style={{ fontSize: 20, color: theme.colors.primary }}>←</Text>
                </TouchableOpacity>
                <View style={styles.headerTitleContainer}>
                    <Text style={[styles.headerTitle, { color: theme.colors.text }]}>Device Status</Text>
                    <Text style={[styles.headerSubtitle, { color: theme.colors.subText }]}>eSSL biometric terminals</Text>
                </View>
            </View>

            {/* List */}
            <FlatList
                data={machines}
                keyExtractor={(item) => item.id}
                renderItem={renderMachineCard}
                contentContainerStyle={styles.listContent}
                ListHeaderComponent={
                    <Text style={[styles.listTitle, { color: theme.colors.text }]}>
                        Biometric Hardware Nodes ({machines.length})
                    </Text>
                }
            />
        </SafeAreaView>
    );
};

export default MachineStatusScreen;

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
    listTitle: {
        fontSize: 15,
        fontWeight: '700',
        marginBottom: 16,
    },
    listContent: {
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: 32,
    },
    card: {
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        borderWidth: 1,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    titleSec: {
        flex: 1,
    },
    machName: {
        fontSize: 16,
        fontWeight: '700',
    },
    machLoc: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 1,
    },
    statusWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 6,
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginRight: 6,
    },
    statusTxt: {
        fontSize: 10,
        fontWeight: '800',
    },
    divider: {
        height: 1,
        marginVertical: 12,
    },
    detailsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    detailCol: {
        flex: 1,
    },
    detailLabel: {
        fontSize: 9,
        fontWeight: '600',
    },
    detailValue: {
        fontSize: 12,
        fontWeight: '700',
        marginTop: 2,
    },
    actionsRow: {
        flexDirection: 'row',
        marginTop: 16,
        justifyContent: 'flex-end',
    },
    actionBtn: {
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 14,
        paddingVertical: 8,
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 110,
    },
    actionText: {
        fontSize: 12,
        fontWeight: '700',
    },
});
