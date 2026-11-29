import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    FlatList,
    TextInput,
    Alert,
    Modal,
    ActivityIndicator,
    Linking,
} from 'react-native';
import { useAppTheme } from '../core/theme/theme';
import { useNavigation } from '@react-navigation/native';
import Icon from '../components/ui/AppIcon';
import { Employee } from '../api/types';
import { useAppSelector } from '../state/hooks';
import { apiClient } from '../api/client';
import { ENDPOINTS } from '../api/endpoint';

const getAvatarColor = (name: string) => {
    const colors = ['#F87171', '#60A5FA', '#34D399', '#FBBF24', '#818CF8', '#A78BFA'];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const index = Math.abs(hash % colors.length);
    return colors[index];
};

export const EmployeeListScreen = () => {
    const { theme } = useAppTheme();
    const navigation = useNavigation<any>();
    const user = useAppSelector((state) => state.auth.user);

    const [employees, setEmployees] = useState<Employee[]>([]);
    const [loading, setLoading] = useState(false);

    const handleContactPress = (type: 'tel' | 'mailto', value: string) => {
        if (!value || value === 'N/A') return;
        const url = `${type}:${value}`;
        Linking.canOpenURL(url)
            .then((supported) => {
                if (supported) {
                    Linking.openURL(url);
                } else {
                    Alert.alert('Not Supported', `Unable to open protocol for: ${value}`);
                }
            })
            .catch(() => {
                Alert.alert('Error', 'An error occurred while opening the dialer/mailer.');
            });
    };

    const [search, setSearch] = useState('');
    const [selectedDept, setSelectedDept] = useState<string>('All');
    const [selectedDesg, setSelectedDesg] = useState<string>('All');
    const [selectedStatus, setSelectedStatus] = useState<string>('All');

    const getDeptCount = (dept: string) => {
        if (dept === 'All') return employees.length;
        return employees.filter((e) => e.department === dept).length;
    };

    const getDesgCount = (desg: string) => {
        if (desg === 'All') return employees.length;
        return employees.filter((e) => e.designation === desg).length;
    };

    const getStatusCount = (status: string) => {
        const deptEmployees = selectedDept === 'All'
            ? employees
            : employees.filter((e) => e.department === selectedDept);
        if (status === 'All') return deptEmployees.length;
        return deptEmployees.filter((e) => e.status === status).length;
    };

    const [regModalVisible, setRegModalVisible] = useState(false);
    const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
    const [regMode, setRegMode] = useState<'Face' | 'Fingerprint' | 'RFID'>('Face');
    const [regStatus, setRegStatus] = useState<'idle' | 'scanning' | 'success'>('idle');

    const [departments, setDepartments] = useState<string[]>(['All']);
    const [designations, setDesignations] = useState<string[]>(['All']);
    const [deptDropdownVisible, setDeptDropdownVisible] = useState(false);
    const [desgDropdownVisible, setDesgDropdownVisible] = useState(false);

    useEffect(() => {
        const fetchEmployees = async () => {
            const reportPersonId = user?.EmployeeCode || user?.id;
            if (!reportPersonId) {
                console.warn('No reporting person ID available');
                return;
            }

            setLoading(true);
            try {
                const response = await apiClient.get(
                    `${ENDPOINTS.GET_SUBORDINATES}/${reportPersonId}`
                );

                const resData = response.data;
                if (resData.success && Array.isArray(resData.data)) {
                    const mappedEmployees: Employee[] = resData.data.map((emp: any) => ({
                        id: emp.EmployeeCode || emp.EmployeeId?.toString() || '',
                        name: emp.EmployeeName || 'N/A',
                        designation: emp.Designation || 'Staff',
                        department: emp.DepartmentSName?.toString() || 'Operations',
                        status: emp.Status === 'Working' ? 'Active' : 'Inactive',
                        email: emp.Email || 'N/A',
                        phone: emp.ContactNo || 'N/A',
                        avatarColor: getAvatarColor(emp.EmployeeName || ''),
                        verificationMode: emp.EmployeeRFIDNumber ? 'RFID' : 'Face',
                        gender: emp.Gender || 'Male',
                    }));
                    setEmployees(mappedEmployees);

                    // Dynamically extract unique departments from the fetched employees list
                    const uniqueDepts = ['All', ...new Set(mappedEmployees.map((e) => e.department))];
                    setDepartments(uniqueDepts);

                    const uniqueDesgs = ['All', ...new Set(mappedEmployees.map((e) => e.designation))];
                    setDesignations(uniqueDesgs);
                } else {
                    Alert.alert('Error', resData.message || 'Failed to retrieve employees list');
                }
            } catch (error: any) {
                console.error('Fetch subordinates error:', error);
                const errorMsg = error.response?.data?.detail?.message ||
                    error.response?.data?.detail ||
                    error.message ||
                    'Failed to fetch employees from server';
                Alert.alert('Network Error', errorMsg);
                setEmployees([]);
                setDepartments(['All']);
                setDesignations(['All']);
            } finally {
                setLoading(false);
            }
        };

        fetchEmployees();
    }, [user]);

    const filteredEmployees = employees.filter((emp) => {
        const matchesSearch =
            emp.name.toLowerCase().includes(search.toLowerCase()) ||
            emp.id.toLowerCase().includes(search.toLowerCase()) ||
            (emp.department && emp.department.toLowerCase().includes(search.toLowerCase())) ||
            (emp.designation && emp.designation.toLowerCase().includes(search.toLowerCase()));
        const matchesDept = selectedDept === 'All' || emp.department === selectedDept;
        const matchesDesg = selectedDesg === 'All' || emp.designation === selectedDesg;
        const matchesStatus = selectedStatus === 'All' || emp.status === selectedStatus;
        return matchesSearch && matchesDept && matchesDesg && matchesStatus;
    });

    const handleRegisterBiometrics = (employee: Employee) => {
        setSelectedEmployee(employee);
        setRegMode(employee.verificationMode || 'Face');
        setRegStatus('idle');
        setRegModalVisible(true);
    };

    const handleDeleteEmployee = (employee: Employee) => {
        Alert.alert(
            'Delete Employee',
            `Are you sure you want to permanently delete ${employee.name} (Code: ${employee.id}) from the central database? This action cannot be undone.`,
            [
                {
                    text: 'Cancel',
                    style: 'cancel',
                },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        setLoading(true);
                        try {
                            const response = await apiClient.delete(
                                `${ENDPOINTS.DELETE_EMPLOYEE}/${employee.id}`
                            );
                            if (response.data.success) {
                                setEmployees((prev) => prev.filter((e) => e.id !== employee.id));
                                Alert.alert('Success', `Successfully deleted ${employee.name} from the central database.`);
                            } else {
                                Alert.alert('Error', response.data.message || 'Failed to delete employee.');
                            }
                        } catch (error: any) {
                            console.error('Delete employee error:', error);
                            const errorMsg = error.response?.data?.detail?.message ||
                                error.response?.data?.detail ||
                                error.message ||
                                'Failed to delete employee from server';
                            Alert.alert('Database Error', errorMsg);
                        } finally {
                            setLoading(false);
                        }
                    },
                },
            ]
        );
    };

    const startMockBiometricReg = () => {
        setRegStatus('scanning');
        setTimeout(() => {
            setRegStatus('success');
            setTimeout(() => {
                if (selectedEmployee) {
                    setEmployees((prev) =>
                        prev.map((e) =>
                            e.id === selectedEmployee.id
                                ? { ...e, verificationMode: regMode }
                                : e
                        )
                    );
                }
                setRegModalVisible(false);
                setRegStatus('idle');
                Alert.alert('Registration Successful', `Successfully registered new ${regMode} template for ${selectedEmployee?.name} on ESSL central node.`);
            }, 1000);
        }, 2000);
    };

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header — royal blue + gold */}
            <View style={[styles.header, { backgroundColor: theme.colors.primary }]}>
                <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
                    <Icon name="back" color="#FFFFFF" size={20} />
                </TouchableOpacity>
                <View style={styles.headerTitleWrap}>
                    <Text style={styles.title}>Employee Directory</Text>
                    <Text style={[styles.headerSub, { color: theme.colors.accent }]}>
                        {filteredEmployees.length} of {employees.length} subordinates
                    </Text>
                </View>
                <View style={{ width: 40 }} />
            </View>

            {/* Filters & Search */}
            <View style={styles.filterSection}>
                <View style={[styles.searchBar, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                    <Icon name="search" color={theme.colors.subText} size={16} />
                    <TextInput
                        placeholder="Search name, code or designation..."
                        placeholderTextColor={theme.colors.subText}
                        value={search}
                        onChangeText={setSearch}
                        style={[styles.searchInput, { color: theme.colors.text }]}
                    />
                    {search !== '' && (
                        <TouchableOpacity onPress={() => setSearch('')}>
                            <Icon name="close" color={theme.colors.subText} size={16} />
                        </TouchableOpacity>
                    )}
                </View>

                {/* Filters Row: Dept & Designation Dropdown Triggers */}
                <View style={{ flexDirection: 'row', marginBottom: 5, marginTop: 10 }}>
                    <View style={{ flex: 1, marginRight: 6 }}>
                        <TouchableOpacity
                            style={[styles.dropdownTrigger, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                            onPress={() => setDeptDropdownVisible(true)}
                            activeOpacity={0.8}
                        >
                            <View style={styles.triggerContent}>
                                <Text style={[styles.triggerText, { color: theme.colors.text }]} numberOfLines={1}>
                                    {selectedDept === 'All' ? `All Depts (${getDeptCount('All')})` : `${selectedDept} (${getDeptCount(selectedDept)})`}
                                </Text>
                            </View>
                            <View style={[styles.chevronWrap, { backgroundColor: theme.colors.primary + '12' }]}>
                                <Text style={{ fontSize: 10, color: theme.colors.primary, fontWeight: '800' }}>▼</Text>
                            </View>
                        </TouchableOpacity>
                    </View>

                    <View style={{ flex: 1, marginLeft: 6 }}>
                        <TouchableOpacity
                            style={[styles.dropdownTrigger, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                            onPress={() => setDesgDropdownVisible(true)}
                            activeOpacity={0.8}
                        >
                            <View style={styles.triggerContent}>
                                <Text style={[styles.triggerText, { color: theme.colors.text }]} numberOfLines={1}>
                                    {selectedDesg === 'All' ? `All Desgs (${getDesgCount('All')})` : `${selectedDesg} (${getDesgCount(selectedDesg)})`}
                                </Text>
                            </View>
                            <View style={[styles.chevronWrap, { backgroundColor: theme.colors.primary + '12' }]}>
                                <Text style={{ fontSize: 10, color: theme.colors.primary, fontWeight: '800' }}>▼</Text>
                            </View>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Status Segmented Pill Bar */}
                <View style={[styles.statusRow, { backgroundColor: theme.colors.border + '25' }]}>
                    {['All', 'Active', 'Inactive'].map((status) => {
                        const count = getStatusCount(status);
                        const isSelected = selectedStatus === status;
                        return (
                            <TouchableOpacity
                                key={status}
                                style={[
                                    styles.statusBtn,
                                    {
                                        backgroundColor: isSelected ? theme.colors.card : 'transparent',
                                        shadowColor: '#000',
                                        shadowOffset: { width: 0, height: 2 },
                                        shadowOpacity: isSelected ? 0.08 : 0,
                                        shadowRadius: 3,
                                        elevation: isSelected ? 2 : 0,
                                    },
                                ]}
                                onPress={() => setSelectedStatus(status)}
                                activeOpacity={0.8}
                            >
                                <Text
                                    style={[
                                        styles.statusBtnText,
                                        { color: isSelected ? theme.colors.primary : theme.colors.subText },
                                    ]}
                                >
                                    {status} • {count}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </View>

            {/* List */}
            {loading ? (
                <View style={styles.loadingWrapper}>
                    <ActivityIndicator size="large" color={theme.colors.primary} />
                    <Text style={[styles.loadingText, { color: theme.colors.subText }]}>Loading records from central node...</Text>
                </View>
            ) : (
                <FlatList
                    data={filteredEmployees}
                    keyExtractor={(item) => item.id}
                    renderItem={({ item }) => (
                        <View style={[styles.employeeCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                            <View style={styles.cardHeader}>
                                <View
                                    style={[
                                        styles.avatarContainer,
                                        // {
                                        //     borderColor: item.status === 'Active' ? theme.colors.success : theme.colors.border,
                                        //     borderWidth: 2.5,
                                        // },
                                    ]}
                                >
                                    <View style={[styles.avatar, { backgroundColor: item.gender === 'Female' ? '#FEE2E2' : '#DBEAFE' }]}>
                                        <Text style={{ fontSize: 22 }}>
                                            {item.gender === 'Female' ? '👩' : '👨'}
                                        </Text>
                                    </View>
                                </View>
                                <View style={styles.meta}>
                                    <Text style={[styles.empName, { color: theme.colors.text }]}>{item.name}</Text>
                                    <Text style={[styles.empDesignation, { color: theme.colors.subText }]}>
                                        {item.designation} • {item.department}
                                    </Text>
                                    <Text style={[styles.empId, { color: theme.colors.subText }]}>Code: {item.id}</Text>
                                </View>
                                <View style={styles.rightHeader}>
                                    <View
                                        style={[
                                            styles.statusBadge,
                                            {
                                                backgroundColor:
                                                    item.status === 'Active' ? theme.colors.success + '15' : theme.colors.error + '15',
                                            },
                                        ]}
                                    >
                                        <View
                                            style={[
                                                styles.statusDot,
                                                { backgroundColor: item.status === 'Active' ? theme.colors.success : theme.colors.error },
                                            ]}
                                        />
                                        <Text
                                            style={[
                                                styles.statusBadgeText,
                                                { color: item.status === 'Active' ? theme.colors.success : theme.colors.error },
                                            ]}
                                        >
                                            {item.status}
                                        </Text>
                                    </View>
                                    <View style={[styles.verModeRow, { backgroundColor: theme.colors.primary + '10' }]}>
                                        <Text style={[styles.verModeText, { color: theme.colors.primary }]}>
                                            {item.verificationMode === 'Face' ? '👤 Face' : item.verificationMode === 'Fingerprint' ? '✋ Finger' : '💳 RFID'}
                                        </Text>
                                    </View>
                                </View>
                            </View>

                            <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

                            {/* Clickable Communication Badges */}
                            <View style={styles.cardDetails}>
                                <TouchableOpacity
                                    style={[styles.detailBadge, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}
                                    onPress={() => handleContactPress('tel', item.phone)}
                                    activeOpacity={0.7}
                                    disabled={item.phone === 'N/A' || !item.phone}
                                >
                                    <View style={[styles.detailIconWrap, { backgroundColor: theme.colors.primary + '12' }]}>
                                        <Icon name="phone" color={theme.colors.primary} size={11} />
                                    </View>
                                    <Text style={[styles.detailText, { color: theme.colors.text }]} numberOfLines={1}>
                                        {item.phone || 'N/A'}
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.detailBadge, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}
                                    onPress={() => handleContactPress('mailto', item.email)}
                                    activeOpacity={0.7}
                                    disabled={item.email === 'N/A' || !item.email}
                                >
                                    <View style={[styles.detailIconWrap, { backgroundColor: theme.colors.primary + '12' }]}>
                                        <Icon name="mail" color={theme.colors.primary} size={11} />
                                    </View>
                                    <Text style={[styles.detailText, { color: theme.colors.text }]} numberOfLines={1}>
                                        {item.email || 'N/A'}
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            <View style={styles.cardActions}>
                                <TouchableOpacity
                                    style={[styles.actionBtn, { borderColor: theme.colors.primary }]}
                                    onPress={() => handleRegisterBiometrics(item)}
                                    activeOpacity={0.7}
                                >
                                    <Icon name="fingerprint" color={theme.colors.primary} size={14} style={{ marginRight: 6 }} />
                                    <Text style={[styles.actionBtnText, { color: theme.colors.primary }]}>Register Device</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.actionBtn, { borderColor: theme.colors.error }]}
                                    onPress={() => handleDeleteEmployee(item)}
                                    activeOpacity={0.7}
                                >
                                    <Icon name="close" color={theme.colors.error} size={12} style={{ marginRight: 6 }} />
                                    <Text style={[styles.actionBtnText, { color: theme.colors.error }]}>Delete</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <View style={[styles.emptyIconWrap, { backgroundColor: theme.colors.primary + '12' }]}>
                                <Icon name="users" color={theme.colors.primary} size={28} />
                            </View>
                            <Text style={[styles.emptyText, { color: theme.colors.text }]}>No records match filters</Text>
                            <Text style={[styles.emptySubText, { color: theme.colors.subText }]}>
                                Try refining your search query or department tags
                            </Text>
                        </View>
                    }
                    contentContainerStyle={styles.listContainer}
                />
            )}

            {/* Biometric Register Modal */}
            <Modal visible={regModalVisible} transparent animationType="fade" onRequestClose={() => setRegModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalContent, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                        <View style={[styles.modalAccentBar, { backgroundColor: theme.colors.accent }]} />
                        <Text style={[styles.modalTitle, { color: theme.colors.text }]}>Register Device Template</Text>
                        <Text style={[styles.modalSub, { color: theme.colors.subText }]}>
                            Configure biometric node credentials for {selectedEmployee?.name}
                        </Text>

                        {/* Select Method */}
                        <View style={styles.methodSelector}>
                            {(['Face', 'Fingerprint', 'RFID'] as const).map((mode) => (
                                <TouchableOpacity
                                    key={mode}
                                    style={[
                                        styles.methodBtn,
                                        {
                                            backgroundColor: regMode === mode ? theme.colors.primary : theme.colors.background,
                                            borderColor: regMode === mode ? theme.colors.primary : theme.colors.border,
                                        },
                                    ]}
                                    onPress={() => setRegMode(mode)}
                                    disabled={regStatus === 'scanning'}
                                    activeOpacity={0.8}
                                >
                                    <Text style={[styles.methodBtnText, { color: regMode === mode ? '#FFFFFF' : theme.colors.text }]}>
                                        {mode === 'Face' ? '👤 Face' : mode === 'Fingerprint' ? '✋ Finger' : '💳 RFID'}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {/* Animation Visualizer with Pulsing Radar and horizontal scanline */}
                        <View style={[
                            styles.visualizerCircle,
                            {
                                borderColor: regStatus === 'success' ? theme.colors.success : theme.colors.primary,
                                backgroundColor: regStatus === 'success'
                                    ? theme.colors.success + '10'
                                    : theme.colors.primary + '08',
                            },
                        ]}>
                            {regStatus === 'idle' && (
                                <Icon name={regMode === 'Face' ? 'user' : 'fingerprint'} color={theme.colors.subText} size={48} />
                            )}
                            {regStatus === 'scanning' && (
                                <View style={styles.scanningPulsar}>
                                    <Icon name={regMode === 'Face' ? 'user' : 'fingerprint'} color={theme.colors.primary} size={48} />
                                    <View style={[styles.scanLine, { backgroundColor: theme.colors.primary }]} />
                                </View>
                            )}
                            {regStatus === 'success' && (
                                <Icon name="checkmark" color={theme.colors.success} size={48} />
                            )}
                        </View>

                        <Text style={[styles.progressStatusText, { color: theme.colors.text }]}>
                            {regStatus === 'idle' && 'Scanner initialized • Stand by'}
                            {regStatus === 'scanning' && 'Calibrating ESSL peripheral node — please point credentials toward lens'}
                            {regStatus === 'success' && 'Verification successful. Biometric package stored.'}
                        </Text>

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={[styles.modalCancelBtn, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}
                                onPress={() => setRegModalVisible(false)}
                                disabled={regStatus === 'scanning'}
                                activeOpacity={0.8}
                            >
                                <Text style={[styles.modalCancelBtnText, { color: theme.colors.text }]}>Cancel</Text>
                            </TouchableOpacity>

                            {regStatus !== 'success' && (
                                <TouchableOpacity
                                    style={[styles.modalConfirmBtn, { backgroundColor: theme.colors.primary }]}
                                    onPress={startMockBiometricReg}
                                    disabled={regStatus === 'scanning'}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.modalConfirmBtnText}>
                                        {regStatus === 'scanning' ? 'Calibrating...' : 'Start Scan'}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Department Picker Modal */}
            <Modal
                visible={deptDropdownVisible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setDeptDropdownVisible(false)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setDeptDropdownVisible(false)}
                >
                    <TouchableOpacity
                        style={[styles.modalContent, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                        activeOpacity={1}
                    >
                        <View style={[styles.modalHeader, { borderBottomColor: theme.colors.border }]}>
                            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>Select Department</Text>
                            <TouchableOpacity onPress={() => setDeptDropdownVisible(false)} style={styles.modalCloseBtn}>
                                <Text style={{ color: theme.colors.text, fontSize: 18, fontWeight: 'bold' }}>×</Text>
                            </TouchableOpacity>
                        </View>
                        <FlatList
                            data={departments}
                            keyExtractor={(item) => item}
                            renderItem={({ item }) => {
                                const count = getDeptCount(item);
                                const isSelected = selectedDept === item;
                                return (
                                    <TouchableOpacity
                                        style={[styles.modalDropdownItem, { borderBottomColor: theme.colors.border }]}
                                        onPress={() => {
                                            setSelectedDept(item);
                                            setDeptDropdownVisible(false);
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        <Text style={[
                                            styles.itemDeptName,
                                            {
                                                color: isSelected ? theme.colors.primary : theme.colors.text,
                                                fontWeight: isSelected ? '800' : '600'
                                            }
                                        ]}>
                                            {item === 'All' ? 'All Departments' : item}
                                        </Text>
                                        <View style={[
                                            styles.itemCountBadge,
                                            {
                                                backgroundColor: isSelected ? theme.colors.primary + '15' : theme.colors.border + '25'
                                            }
                                        ]}>
                                            <Text style={[
                                                styles.itemCountText,
                                                {
                                                    color: isSelected ? theme.colors.primary : theme.colors.subText
                                                }
                                            ]}>
                                                {count}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
                                );
                            }}
                            contentContainerStyle={styles.modalListContent}
                            style={{ width: '100%', maxHeight: 300 }}
                        />
                    </TouchableOpacity>
                </TouchableOpacity>
            </Modal>

            {/* Designation Picker Modal */}
            <Modal
                visible={desgDropdownVisible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setDesgDropdownVisible(false)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setDesgDropdownVisible(false)}
                >
                    <TouchableOpacity
                        style={[styles.modalContent, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                        activeOpacity={1}
                    >
                        <View style={[styles.modalHeader, { borderBottomColor: theme.colors.border }]}>
                            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>Select Designation</Text>
                            <TouchableOpacity onPress={() => setDesgDropdownVisible(false)} style={styles.modalCloseBtn}>
                                <Text style={{ color: theme.colors.text, fontSize: 18, fontWeight: 'bold' }}>×</Text>
                            </TouchableOpacity>
                        </View>
                        <FlatList
                            data={designations}
                            keyExtractor={(item) => item}
                            renderItem={({ item }) => {
                                const count = getDesgCount(item);
                                const isSelected = selectedDesg === item;
                                return (
                                    <TouchableOpacity
                                        style={[styles.modalDropdownItem, { borderBottomColor: theme.colors.border }]}
                                        onPress={() => {
                                            setSelectedDesg(item);
                                            setDesgDropdownVisible(false);
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        <Text style={[
                                            styles.itemDeptName,
                                            {
                                                color: isSelected ? theme.colors.primary : theme.colors.text,
                                                fontWeight: isSelected ? '800' : '600'
                                            }
                                        ]}>
                                            {item === 'All' ? 'All Designations' : item}
                                        </Text>
                                        <View style={[
                                            styles.itemCountBadge,
                                            {
                                                backgroundColor: isSelected ? theme.colors.primary + '15' : theme.colors.border + '25'
                                            }
                                        ]}>
                                            <Text style={[
                                                styles.itemCountText,
                                                {
                                                    color: isSelected ? theme.colors.primary : theme.colors.subText
                                                }
                                            ]}>
                                                {count}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
                                );
                            }}
                            contentContainerStyle={styles.modalListContent}
                            style={{ width: '100%', maxHeight: 300 }}
                        />
                    </TouchableOpacity>
                </TouchableOpacity>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: 52,
        paddingBottom: 20,
        borderBottomLeftRadius: 24,
        borderBottomRightRadius: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 10,
        elevation: 6,
    },

    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(255, 255, 255, 0.15)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitleWrap: {
        alignItems: 'center',
    },
    title: {
        fontSize: 18,
        fontWeight: '800',
        color: '#FFFFFF',
        letterSpacing: 0.5,
    },
    headerSub: {
        fontSize: 11,
        fontWeight: '600',
        marginTop: 2,
        letterSpacing: 0.5,
    },
    filterSection: {
        paddingTop: 16,
        paddingHorizontal: 16,
    },
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        borderRadius: 16,
        borderWidth: 1,
        height: 50,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.02,
        shadowRadius: 4,
        elevation: 1,
    },
    searchInput: {
        flex: 1,
        marginLeft: 10,
        fontSize: 14,
        fontWeight: '600',
    },
    deptScroll: {
        marginTop: 12,
        flexDirection: 'row',
    },
    filterTab: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 12,
        borderWidth: 1,
        marginRight: 8,
        height: 36,
        justifyContent: 'center',
        alignItems: 'center',
    },
    filterTabText: {
        fontSize: 12,
        fontWeight: '700',
    },
    statusRow: {
        flexDirection: 'row',
        marginTop: 12,
        marginBottom: 8,
        padding: 4,
        borderRadius: 14,
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    statusBtn: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        marginHorizontal: 2,
    },
    statusBtnText: {
        fontSize: 11,
        fontWeight: '700',
    },
    listContainer: {
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 40,
    },
    employeeCard: {
        borderRadius: 24,
        borderWidth: 1,
        padding: 16,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatarContainer: {
        borderRadius: 16,
        padding: 1.5,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarInitials: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '800',
    },
    meta: {
        flex: 1,
        marginLeft: 12,
    },
    empName: {
        fontSize: 15,
        fontWeight: '800',
    },
    empDesignation: {
        fontSize: 12,
        fontWeight: '600',
        marginTop: 1,
    },
    empId: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 1,
    },
    rightHeader: {
        alignItems: 'flex-end',
        justifyContent: 'center',
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        marginBottom: 6,
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        marginRight: 6,
    },
    statusBadgeText: {
        fontSize: 9,
        fontWeight: '800',
        textTransform: 'uppercase',
        letterSpacing: 0.3,
    },
    verModeRow: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    verModeText: {
        fontSize: 9,
        fontWeight: '800',
        textTransform: 'uppercase',
    },
    divider: {
        height: 1,
        marginVertical: 14,
        opacity: 0.6,
    },
    cardDetails: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 8,
    },
    detailBadge: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 6,
        borderRadius: 12,
        borderWidth: 0.5,
    },
    detailIconWrap: {
        width: 20,
        height: 20,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 6,
    },
    detailText: {
        flex: 1,
        fontSize: 11,
        fontWeight: '600',
    },
    cardActions: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 14,
        gap: 12,
    },
    actionBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        borderRadius: 14,
        borderWidth: 1.5,
    },
    actionBtnText: {
        fontSize: 12,
        fontWeight: '800',
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
    },
    emptyIconWrap: {
        width: 64,
        height: 64,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    emptyText: {
        fontSize: 15,
        fontWeight: '700',
    },
    emptySubText: {
        fontSize: 12,
        fontWeight: '500',
        marginTop: 4,
    },
    modalOverlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
    },
    modalContent: {
        width: '85%',
        borderRadius: 24,
        borderWidth: 1,
        padding: 24,
        alignItems: 'center',
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.3,
        shadowRadius: 16,
        elevation: 10,
    },
    modalAccentBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 4,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    modalSub: {
        fontSize: 12,
        fontWeight: '600',
        marginTop: 4,
        textAlign: 'center',
        marginBottom: 20,
    },
    methodSelector: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        width: '100%',
        marginBottom: 24,
    },
    methodBtn: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        alignItems: 'center',
        marginHorizontal: 4,
    },
    methodBtnText: {
        fontSize: 11,
        fontWeight: '800',
    },
    visualizerCircle: {
        width: 120,
        height: 120,
        borderRadius: 60,
        borderWidth: 2.5,
        borderStyle: 'dashed',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
        position: 'relative',
        overflow: 'hidden',
    },
    scanLine: {
        position: 'absolute',
        left: 0,
        right: 0,
        height: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 3,
        elevation: 3,
        width: '100%',
        top: '50%',
    },
    scanningPulsar: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    progressStatusText: {
        fontSize: 12,
        fontWeight: '700',
        textAlign: 'center',
        marginBottom: 24,
        paddingHorizontal: 20,
        height: 34,
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        width: '100%',
    },
    modalCancelBtn: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 14,
        borderWidth: 1,
        alignItems: 'center',
        marginRight: 6,
    },
    modalCancelBtnText: {
        fontSize: 13,
        fontWeight: '800',
    },
    modalConfirmBtn: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 14,
        alignItems: 'center',
        marginLeft: 6,
    },
    modalConfirmBtnText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '800',
    },
    loadingWrapper: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 40,
    },
    loadingText: {
        fontSize: 13,
        fontWeight: '700',
        marginTop: 12,
    },
    formGroup: {
        marginTop: 12,
        marginBottom: 4,
    },
    dropdownTrigger: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        borderRadius: 16,
        borderWidth: 1,
        height: 48,
    },
    triggerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    triggerText: {
        fontSize: 14,
        fontWeight: '600',
    },
    chevronWrap: {
        width: 24,
        height: 24,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        width: '100%',
        paddingBottom: 14,
        borderBottomWidth: 1,
        marginBottom: 10,
    },
    modalCloseBtn: {
        width: 32,
        height: 32,
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalDropdownItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 14,
        borderBottomWidth: 1,
        width: '100%',
    },
    itemDeptName: {
        fontSize: 14,
    },
    itemCountBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
    },
    itemCountText: {
        fontSize: 11,
        fontWeight: '700',
    },
    modalListContent: {
        paddingBottom: 10,
        width: '100%',
    },
});

export default EmployeeListScreen;