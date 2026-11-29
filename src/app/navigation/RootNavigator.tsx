import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator, StyleSheet, Image, Text, TouchableOpacity } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AuthNavigator from './AuthNavigator';
import MainAppNavigator from './MainAppNavigator';
import { useAppSelector, useAppDispatch } from '../../state/hooks';
import { getToken, getUser } from '../../libs/storage/authStorage';
import { setCredentials } from '../../state/slices/authSlice';
import { apiClient } from '../../api/client';

const Stack = createNativeStackNavigator();

const RootNavigator: React.FC = () => {
    const dispatch = useAppDispatch();
    const isLoggedIn = useAppSelector((state) => state.auth.isLoggedIn);
    const [initializing, setInitializing] = useState(true);
    const [isNetworkWorking, setIsNetworkWorking] = useState(true);
    const [checkingNetwork, setCheckingNetwork] = useState(false);

    const checkNetworkConnection = async () => {
        setCheckingNetwork(true);
        try {
            // Ping the server to check connectivity
            await apiClient.get('/employees-by-report-person/ping', { timeout: 3000 });
            setIsNetworkWorking(true);
            return true;
        } catch (error: any) {
            if (error.response) {
                // If the server responded with any HTTP status, it is online!
                setIsNetworkWorking(true);
                return true;
            }
            setIsNetworkWorking(false);
            return false;
        } finally {
            setCheckingNetwork(false);
        }
    };

    useEffect(() => {
        const bootstrapAsync = async () => {
            try {
                const token = await getToken();
                const user = await getUser();
                if (token && user) {
                    dispatch(setCredentials({ token, refreshToken: null, user }));
                }
            } catch (e) {
                console.warn('Failed to restore auth token from storage:', e);
            }

            // Verify backend server connectivity before finishing initialization
            await checkNetworkConnection();
            setInitializing(false);
        };
        bootstrapAsync();
    }, [dispatch]);

    if (initializing) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#4F46E5" />
            </View>
        );
    }

    if (!isNetworkWorking) {
        return (
            <View style={styles.errorContainer}>
                <Image
                    source={require('../../assets/images/network_error.jpg')}
                    style={styles.errorImage}
                />
                <Text style={styles.errorTitle}>Server Unreachable</Text>
                <Text style={styles.errorDescription}>
                    We couldn't connect to the network.
                    {"\n\n"}
                    Please check your network settings and make sure the Internet Connection.
                </Text>
                <TouchableOpacity
                    style={styles.retryButton}
                    onPress={checkNetworkConnection}
                    disabled={checkingNetwork}
                >
                    {checkingNetwork ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                        <Text style={styles.retryButtonText}>Retry Connection</Text>
                    )}
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
            {isLoggedIn ? (
                <Stack.Screen name="MainApp" component={MainAppNavigator} />
            ) : (
                <Stack.Screen name="Auth" component={AuthNavigator} />
            )}
        </Stack.Navigator>
    );
};

const styles = StyleSheet.create({
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
    },
    errorContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        paddingHorizontal: 24,
    },
    errorImage: {
        width: 250,
        height: 250,
        resizeMode: 'contain',
        marginBottom: 24,
    },
    errorTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: '#1E293B',
        textAlign: 'center',
        marginBottom: 12,
    },
    errorDescription: {
        fontSize: 14,
        color: '#64748B',
        textAlign: 'center',
        lineHeight: 20,
        marginBottom: 32,
        paddingHorizontal: 16,
    },
    retryButton: {
        backgroundColor: '#4F46E5',
        paddingHorizontal: 36,
        paddingVertical: 14,
        borderRadius: 12,
        shadowColor: '#4F46E5',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 4,
        minWidth: 200,
        alignItems: 'center',
        justifyContent: 'center',
    },
    retryButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: 'bold',
    },
});

export default RootNavigator;
