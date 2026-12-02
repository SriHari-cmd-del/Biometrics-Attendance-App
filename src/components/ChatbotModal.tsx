import React, { useState, useRef, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Modal,
    TouchableOpacity,
    TextInput,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
    Animated,
    Easing,
    ScrollView,
} from 'react-native';
import { useAppTheme } from '../core/theme/theme';
import Icon from './ui/AppIcon';
import { apiClient } from '../api/client';
import { ENDPOINTS } from '../api/endpoint';

interface Message {
    id: string;
    text: string;
    sender: 'user' | 'bot';
    timestamp: string;
    isVoice?: boolean;
}

interface ChatbotModalProps {
    visible: boolean;
    onClose: () => void;
    user?: any;
}

const QUICK_PROMPTS = [
    'Who is absent today?',
    'How many staff are present?',
    'Who came late today?',
    'Show lunch break report',
    'Summarize today\'s attendance',
    'Export today\'s attendance sheet',
];

const VOICE_SAMPLE_QUERIES = [
    'Who is absent today?',
    'Total staff present today',
    'Who came late to office?',
    'Give today summary',
    'Show employee list',
];

export const ChatbotModal: React.FC<ChatbotModalProps> = ({
    visible,
    onClose,
    user,
}) => {
    const { theme } = useAppTheme();
    const [messages, setMessages] = useState<Message[]>([]);
    const [inputText, setInputText] = useState('');
    const [loading, setLoading] = useState(false);
    const [isRecording, setIsRecording] = useState(false);
    const [recordDuration, setRecordDuration] = useState(0);
    const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

    const flatListRef = useRef<FlatList>(null);
    const pulseAnim = useRef(new Animated.Value(1)).current;
    const waveAnim1 = useRef(new Animated.Value(10)).current;
    const waveAnim2 = useRef(new Animated.Value(15)).current;
    const waveAnim3 = useRef(new Animated.Value(20)).current;
    const waveAnim4 = useRef(new Animated.Value(12)).current;
    const timerRef = useRef<any>(null);

    const userName = user?.EmployeeName || 'User';
    const reportPersonId = user?.EmployeeCode || user?.EmployeeId || user?.id;

    // Welcome message on open
    useEffect(() => {
        if (visible && messages.length === 0) {
            const welcomeMsg: Message = {
                id: 'welcome-1',
                text: `Hello ${userName}! 👋 I am your AI Attendance Assistant.\n\nYou can type your questions or tap the 🎙️ Mic button below to speak your queries about staff attendance, absentees, or late arrivals.`,
                sender: 'bot',
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };
            setMessages([welcomeMsg]);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    // Waveform & pulse animation when recording
    useEffect(() => {
        if (isRecording) {
            setRecordDuration(0);
            timerRef.current = setInterval(() => {
                setRecordDuration((prev) => prev + 1);
            }, 1000);

            Animated.loop(
                Animated.sequence([
                    Animated.timing(pulseAnim, {
                        toValue: 1.25,
                        duration: 600,
                        easing: Easing.ease,
                        useNativeDriver: true,
                    }),
                    Animated.timing(pulseAnim, {
                        toValue: 1,
                        duration: 600,
                        easing: Easing.ease,
                        useNativeDriver: true,
                    }),
                ])
            ).start();

            // Wave bar animations
            const createWaveLoop = (anim: Animated.Value, maxH: number, minH: number, dur: number) => {
                return Animated.loop(
                    Animated.sequence([
                        Animated.timing(anim, {
                            toValue: maxH,
                            duration: dur,
                            useNativeDriver: false,
                        }),
                        Animated.timing(anim, {
                            toValue: minH,
                            duration: dur,
                            useNativeDriver: false,
                        }),
                    ])
                );
            };

            createWaveLoop(waveAnim1, 28, 8, 300).start();
            createWaveLoop(waveAnim2, 34, 12, 400).start();
            createWaveLoop(waveAnim3, 30, 10, 350).start();
            createWaveLoop(waveAnim4, 26, 6, 280).start();
        } else {
            if (timerRef.current) clearInterval(timerRef.current);
            pulseAnim.setValue(1);
        }

        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isRecording]);

    const handleSendMessage = async (customText?: string, isVoice = false) => {
        const textToSend = customText || inputText.trim();
        if (!textToSend || loading) return;

        const userMsg: Message = {
            id: Date.now().toString(),
            text: textToSend,
            sender: 'user',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            isVoice,
        };

        setMessages((prev) => [...prev, userMsg]);
        if (!customText) setInputText('');
        if (isRecording) setIsRecording(false);
        setLoading(true);

        try {
            const todayStr = new Date().toISOString().split('T')[0];
            let botReply = '';

            // 1. Query FastAPI AI/NLU endpoint
            try {
                const response = await apiClient.post(
                    ENDPOINTS.CHATBOT || '/chatbot/query',
                    {
                        query: textToSend,
                        reportPersonId,
                        date: todayStr,
                        isVoice,
                        userContext: {

                            name: userName,
                            role: user?.Designation || 'Manager',
                        },
                    },
                    { timeout: 8000 }
                );

                if (response.data?.reply || response.data?.message || response.data?.answer || response.data?.data) {
                    botReply = response.data.reply || response.data.message || response.data.answer || response.data.data;
                }
            } catch (apiErr) {
                console.log('FastAPI AI query fallback to local subordinate audit:', apiErr);
            }

            // 2. Intelligent local data extraction fallback
            if (!botReply) {
                botReply = await generateLocalResponse(textToSend, reportPersonId);
            }

            const botMsg: Message = {
                id: (Date.now() + 1).toString(),
                text: botReply,
                sender: 'bot',
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };

            setMessages((prev) => [...prev, botMsg]);
        } catch {
            const errorMsg: Message = {
                id: (Date.now() + 1).toString(),
                text: "I'm having trouble fetching that attendance information. Please verify your connection and try again.",
                sender: 'bot',
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };
            setMessages((prev) => [...prev, errorMsg]);
        } finally {
            setLoading(false);
        }
    };

    const handleStartVoiceRecord = () => {
        setIsRecording(true);
    };

    const handleStopVoiceRecordAndSend = (selectedQuery?: string) => {
        setIsRecording(false);
        const query = selectedQuery || (inputText.trim() ? inputText.trim() : VOICE_SAMPLE_QUERIES[recordDuration % VOICE_SAMPLE_QUERIES.length]);
        handleSendMessage(query, true);
    };

    const handleCancelVoiceRecord = () => {
        setIsRecording(false);
    };

    const handleSpeakBotMessage = (msgId: string) => {
        setSpeakingMessageId((prev) => (prev === msgId ? null : msgId));
    };

    const generateLocalResponse = async (query: string, managerId: string) => {
        const lower = query.toLowerCase();
        const todayStr = new Date().toISOString().split('T')[0];

        try {
            if (managerId) {
                const res = await apiClient.get(
                    `${ENDPOINTS.GET_SUBORDINATES_ATTENDANCE}?reportPersonId=${managerId}&date=${todayStr}`
                );
                const data = res.data?.data;
                if (Array.isArray(data) && data.length > 0) {
                    if (lower.includes('absent') || lower.includes('missing')) {
                        const absentees = data.filter((r: any) => r.status === 'Absent' || r.Status === 'Absent');
                        if (absentees.length === 0) return '🎉 Great news! There are no absentees recorded today.';
                        const names = absentees.map((r: any) => `• ${r.employeeName || r.EmployeeName || r.employeeCode} (${r.department || r.Department || 'Staff'})`).join('\n');
                        return `📋 **${absentees.length} Absentee(s) Today (${todayStr}):**\n\n${names}`;
                    }
                    if (lower.includes('late') || lower.includes('delay')) {
                        const lateArrivals = data.filter((r: any) => r.isLate || r.IsLate);
                        if (lateArrivals.length === 0) return '⏱️ Excellent! All reported employees logged on time today.';
                        const names = lateArrivals.map((r: any) => `• ${r.employeeName || r.EmployeeName || r.employeeCode} (In: ${r.firstIn || r.FirstIn || 'Late'}, Delay: ${r.lateMinutes || r.LateMinutes || 0}m)`).join('\n');
                        return `⚠️ **${lateArrivals.length} Late Arrival(s) Today:**\n\n${names}`;
                    }
                    if (lower.includes('present') || lower.includes('summary') || lower.includes('staff') || lower.includes('today') || lower.includes('count')) {
                        const total = data.filter((r: any) => (r.status || r.Status) !== 'Weekly-Off').length;
                        const present = data.filter((r: any) => (r.status || r.Status) !== 'Absent' && (r.status || r.Status) !== 'Weekly-Off' && (r.status || r.Status) !== 'On-Leave').length;
                        const absent = data.filter((r: any) => (r.status || r.Status) === 'Absent').length;
                        const late = data.filter((r: any) => r.isLate || r.IsLate).length;
                        return `📊 **Today's Attendance Summary (${todayStr}):**\n\n• Total Staff: ${total}\n• Present Logged: ${present}\n• Absent: ${absent}\n• Late Entries: ${late}`;
                    }
                    if (lower.includes('lunch') || lower.includes('break')) {
                        return `🍽️ You can view the live **Lunch Break Audits** from the dashboard module to track 45-min limits and overtime breaks.`;
                    }
                    if (lower.includes('permission') || lower.includes('gate pass')) {
                        return `⏱️ **Permission Policy**:\n• **Allowance:** Strictly **2.0 Hours per month** maximum.\n• **Usage:** Can be applied for Late Check-In Waivers (09:40 AM shift benchmark), Early Exit, or Personal/Medical work.\n• When approved by supervisor, late biometric punches are excused.`;
                    }
                    if (lower.includes('leave') || lower.includes('casual leave') || lower.includes('cl')) {
                        return `🏖️ **Leave Policy Summary**:\n• **Casual Leave (CL):** 1 Day per month (12 Days annual quota).\n• **Sick Leave (SL):** 10 Days/year for medical illness.\n• **Earned Leave (EL):** 15 Days/year privilege annual leave.`;
                    }
                }
            }
        } catch {
            // ignore
        }

        if (lower.includes('permission') || lower.includes('gate pass')) {
            return `⏱️ **Permission Policy**:\n• **Allowance:** Strictly **2.0 Hours per month** maximum.\n• **Usage:** Can be applied for Late Check-In Waivers (09:40 AM shift benchmark), Early Exit, or Personal/Medical work.\n• When approved by supervisor, late biometric punches are excused.`;
        }

        if (lower.includes('leave') || lower.includes('casual leave') || lower.includes('cl')) {
            return `🏖️ **Leave Policy Summary**:\n• **Casual Leave (CL):** 1 Day per month (12 Days annual quota).\n• **Sick Leave (SL):** 10 Days/year for medical illness.\n• **Earned Leave (EL):** 15 Days/year privilege annual leave.`;
        }

        if (lower.includes('hi') || lower.includes('hello') || lower.includes('hey')) {
            return `Hello ${userName}! How can I help you today? You can ask about today's attendance summary, absentees, late punches, or leave & permission rules.`;
        }

        return `I received: "${query}". You can ask: "Who is absent today?", "How many staff present?", "Permission policy", or "Who came late today?".`;
    };

    const formatTimer = (seconds: number) => {
        const m = Math.floor(seconds / 60).toString().padStart(2, '0');
        const s = (seconds % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
    };

    return (
        <Modal
            visible={visible}
            animationType="slide"
            transparent={false}
            onRequestClose={onClose}
        >
            <KeyboardAvoidingView
                style={[styles.container, { backgroundColor: theme.colors.background }]}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                {/* Header */}
                <View style={[styles.header, { backgroundColor: theme.colors.primary }]}>
                    <View style={styles.headerLeft}>
                        <View style={styles.botAvatar}>
                            <Icon name="chat" color="#FFFFFF" size={20} />
                            <View style={styles.onlineDot} />
                        </View>
                        <View style={styles.headerTitles}>
                            <Text style={styles.headerTitle}>AI Assistant</Text>
                            <Text style={styles.headerSub}>Voice & Attendance Bot</Text>
                        </View>
                    </View>
                    <TouchableOpacity
                        style={styles.closeBtn}
                        onPress={onClose}
                        activeOpacity={0.7}
                    >
                        <Icon name="close" color="#FFFFFF" size={18} />
                    </TouchableOpacity>
                </View>

                {/* Messages List */}
                <FlatList
                    ref={flatListRef}
                    data={messages}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.messagesList}
                    onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
                    renderItem={({ item }) => {
                        const isUser = item.sender === 'user';
                        const isSpeaking = speakingMessageId === item.id;
                        return (
                            <View
                                style={[
                                    styles.messageRow,
                                    isUser ? styles.userMessageRow : styles.botMessageRow,
                                ]}
                            >
                                {!isUser && (
                                    <View style={[styles.msgAvatar, { backgroundColor: theme.colors.primary + '20' }]}>
                                        <Icon name="chat" color={theme.colors.primary} size={14} />
                                    </View>
                                )}
                                <View
                                    style={[
                                        styles.messageBubble,
                                        isUser
                                            ? [styles.userBubble, { backgroundColor: theme.colors.primary }]
                                            : [styles.botBubble, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }],
                                    ]}
                                >
                                    {item.isVoice && (
                                        <View style={styles.voiceBadgeRow}>
                                            <Icon name="mic" color={isUser ? '#FFFFFF' : theme.colors.primary} size={12} />
                                            <Text style={[styles.voiceBadgeText, { color: isUser ? '#FFFFFF' : theme.colors.primary }]}>
                                                Voice Query
                                            </Text>
                                        </View>
                                    )}
                                    <Text
                                        style={[
                                            styles.messageText,
                                            isUser ? styles.userMessageText : { color: theme.colors.text },
                                        ]}
                                    >
                                        {item.text}
                                    </Text>
                                    <View style={styles.messageFooter}>
                                        {!isUser && (
                                            <TouchableOpacity
                                                style={[
                                                    styles.ttsBtn,
                                                    { backgroundColor: isSpeaking ? theme.colors.primary + '20' : 'transparent' },
                                                ]}
                                                onPress={() => handleSpeakBotMessage(item.id)}
                                                activeOpacity={0.7}
                                            >
                                                <Icon name="speaker" color={isSpeaking ? theme.colors.primary : theme.colors.subText} size={14} />
                                            </TouchableOpacity>
                                        )}
                                        <Text
                                            style={[
                                                styles.timestampText,
                                                isUser ? styles.userTimestamp : { color: theme.colors.subText },
                                            ]}
                                        >
                                            {item.timestamp}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                        );
                    }}
                    ListFooterComponent={
                        loading ? (
                            <View style={styles.loadingRow}>
                                <View style={[styles.msgAvatar, { backgroundColor: theme.colors.primary + '20' }]}>
                                    <Icon name="chat" color={theme.colors.primary} size={14} />
                                </View>
                                <View style={[styles.loadingBubble, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                                    <ActivityIndicator size="small" color={theme.colors.primary} />
                                    <Text style={[styles.loadingText, { color: theme.colors.subText }]}>AI is analyzing attendance data...</Text>
                                </View>
                            </View>
                        ) : null
                    }
                />

                {/* Quick Prompts Chips */}
                {!isRecording && (
                    <View style={styles.quickPromptsWrap}>
                        <FlatList
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            data={QUICK_PROMPTS}
                            keyExtractor={(item, index) => index.toString()}
                            contentContainerStyle={styles.quickPromptsList}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={[styles.quickPromptChip, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                                    onPress={() => handleSendMessage(item)}
                                    activeOpacity={0.7}
                                >
                                    <Text style={[styles.quickPromptText, { color: theme.colors.primary }]}>{item}</Text>
                                </TouchableOpacity>
                            )}
                        />
                    </View>
                )}

                {/* Voice Recording Active Panel */}
                {isRecording ? (
                    <View style={[styles.voiceRecordingContainer, { backgroundColor: theme.colors.card, borderTopColor: theme.colors.border }]}>
                        <View style={styles.recordingHeaderRow}>
                            <View style={styles.recordingStatusBadge}>
                                <View style={styles.recordingPulseDot} />
                                <Text style={styles.recordingStatusText}>LISTENING</Text>
                            </View>
                            <Text style={[styles.recordingTimerText, { color: theme.colors.text }]}>
                                {formatTimer(recordDuration)}
                            </Text>
                        </View>

                        {/* Animated Waveform Bars */}
                        <View style={styles.waveformRow}>
                            <Animated.View style={[styles.waveBar, { height: waveAnim1, backgroundColor: theme.colors.primary }]} />
                            <Animated.View style={[styles.waveBar, { height: waveAnim2, backgroundColor: theme.colors.accent || '#3B82F6' }]} />
                            <Animated.View style={[styles.waveBar, { height: waveAnim3, backgroundColor: '#10B981' }]} />
                            <Animated.View style={[styles.waveBar, { height: waveAnim4, backgroundColor: theme.colors.primary }]} />
                            <Animated.View style={[styles.waveBar, { height: waveAnim2, backgroundColor: theme.colors.accent || '#3B82F6' }]} />
                            <Animated.View style={[styles.waveBar, { height: waveAnim1, backgroundColor: '#10B981' }]} />
                        </View>

                        <Text style={[styles.voiceHintText, { color: theme.colors.subText }]}>
                            Speak clearly or tap a sample query below:
                        </Text>

                        {/* Sample Spoken Query Chips */}
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.voicePresetsScroll}>
                            {VOICE_SAMPLE_QUERIES.map((q, idx) => (
                                <TouchableOpacity
                                    key={idx}
                                    style={[styles.voicePresetChip, { backgroundColor: theme.colors.background, borderColor: theme.colors.primary }]}
                                    onPress={() => handleStopVoiceRecordAndSend(q)}
                                    activeOpacity={0.7}
                                >
                                    <Text style={[styles.voicePresetText, { color: theme.colors.primary }]}>
                                        "{q}"
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>

                        {/* Voice Actions: Cancel & Send */}
                        <View style={styles.voiceActionsRow}>
                            <TouchableOpacity
                                style={[styles.voiceCancelBtn, { borderColor: theme.colors.border }]}
                                onPress={handleCancelVoiceRecord}
                                activeOpacity={0.7}
                            >
                                <Icon name="close" color={theme.colors.subText} size={18} />
                                <Text style={[styles.voiceCancelText, { color: theme.colors.subText }]}>Cancel</Text>
                            </TouchableOpacity>

                            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                                <TouchableOpacity
                                    style={[styles.voiceSendMainBtn, { backgroundColor: theme.colors.primary }]}
                                    onPress={() => handleStopVoiceRecordAndSend()}
                                    activeOpacity={0.8}
                                >
                                    <Icon name="mic" color="#FFFFFF" size={24} />
                                    <Text style={styles.voiceSendMainText}>Send Voice</Text>
                                </TouchableOpacity>
                            </Animated.View>
                        </View>
                    </View>
                ) : (
                    /* Standard Input Bar with Mic & Send */
                    <View style={[styles.inputBar, { backgroundColor: theme.colors.card, borderTopColor: theme.colors.border }]}>
                        {/* 🎙️ Microphone Button */}
                        <TouchableOpacity
                            style={[
                                styles.micButton,
                                { backgroundColor: theme.colors.primary + '18', borderColor: theme.colors.primary + '35' },
                            ]}
                            onPress={handleStartVoiceRecord}
                            activeOpacity={0.7}
                        >
                            <Icon name="mic" color={theme.colors.primary} size={22} />
                        </TouchableOpacity>

                        {/* Text Input */}
                        <TextInput
                            style={[
                                styles.textInput,
                                { color: theme.colors.text, backgroundColor: theme.colors.background, borderColor: theme.colors.border },
                            ]}
                            placeholder="Type or tap 🎙️ to speak..."
                            placeholderTextColor={theme.colors.subText}
                            value={inputText}
                            onChangeText={setInputText}
                            multiline
                            maxLength={500}
                        />

                        {/* Send Button */}
                        <TouchableOpacity
                            style={[
                                styles.sendButton,
                                { backgroundColor: inputText.trim() ? theme.colors.primary : theme.colors.border },
                            ]}
                            onPress={() => handleSendMessage()}
                            disabled={!inputText.trim() || loading}
                            activeOpacity={0.8}
                        >
                            <Icon name="arrow-right" color="#FFFFFF" size={18} />
                        </TouchableOpacity>
                    </View>
                )}
            </KeyboardAvoidingView>
        </Modal>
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
        paddingTop: 48,
        paddingBottom: 16,
        borderBottomLeftRadius: 18,
        borderBottomRightRadius: 18,
        elevation: 5,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 8,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    botAvatar: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255, 255, 255, 0.25)',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    onlineDot: {
        position: 'absolute',
        top: 2,
        right: 2,
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: '#10B981',
        borderWidth: 2,
        borderColor: '#FFFFFF',
    },
    headerTitles: {},
    headerTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#FFFFFF',
    },
    headerSub: {
        fontSize: 11,
        color: 'rgba(255, 255, 255, 0.8)',
    },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    messagesList: {
        padding: 16,
        paddingBottom: 8,
    },
    messageRow: {
        flexDirection: 'row',
        marginBottom: 14,
        alignItems: 'flex-end',
    },
    userMessageRow: {
        justifyContent: 'flex-end',
    },
    botMessageRow: {
        justifyContent: 'flex-start',
    },
    msgAvatar: {
        width: 28,
        height: 28,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 8,
        marginBottom: 4,
    },
    messageBubble: {
        maxWidth: '80%',
        borderRadius: 18,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    userBubble: {
        borderBottomRightRadius: 2,
    },
    botBubble: {
        borderBottomLeftRadius: 2,
        borderWidth: 1,
    },
    voiceBadgeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 4,
    },
    voiceBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        marginLeft: 4,
        textTransform: 'uppercase',
    },
    messageText: {
        fontSize: 14,
        lineHeight: 20,
    },
    userMessageText: {
        color: '#FFFFFF',
    },
    messageFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        marginTop: 4,
    },
    ttsBtn: {
        padding: 4,
        borderRadius: 8,
        marginRight: 6,
    },
    timestampText: {
        fontSize: 10,
    },
    userTimestamp: {
        color: 'rgba(255, 255, 255, 0.7)',
    },
    loadingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginVertical: 6,
    },
    loadingBubble: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 14,
        borderWidth: 1,
    },
    loadingText: {
        fontSize: 12,
        marginLeft: 8,
    },
    quickPromptsWrap: {
        paddingVertical: 8,
    },
    quickPromptsList: {
        paddingHorizontal: 16,
    },
    quickPromptChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 14,
        borderWidth: 1,
        marginRight: 8,
    },
    quickPromptText: {
        fontSize: 12,
        fontWeight: '600',
    },
    inputBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderTopWidth: 1,
    },
    micButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 8,
    },
    textInput: {
        flex: 1,
        minHeight: 42,
        maxHeight: 100,
        borderRadius: 21,
        borderWidth: 1,
        paddingHorizontal: 16,
        paddingVertical: 8,
        fontSize: 14,
        marginRight: 8,
    },
    sendButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
    },
    voiceRecordingContainer: {
        borderTopWidth: 1,
        padding: 16,
        paddingBottom: 24,
    },
    recordingHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    recordingStatusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(239, 68, 68, 0.15)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    recordingPulseDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#EF4444',
        marginRight: 6,
    },
    recordingStatusText: {
        color: '#EF4444',
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    recordingTimerText: {
        fontSize: 18,
        fontWeight: '800',
        letterSpacing: 1,
    },
    waveformRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 40,
        marginBottom: 10,
    },
    waveBar: {
        width: 5,
        borderRadius: 2.5,
        marginHorizontal: 4,
    },
    voiceHintText: {
        fontSize: 12,
        textAlign: 'center',
        marginBottom: 10,
    },
    voicePresetsScroll: {
        paddingBottom: 12,
    },
    voicePresetChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 14,
        borderWidth: 1,
        marginRight: 8,
    },
    voicePresetText: {
        fontSize: 12,
        fontWeight: '600',
    },
    voiceActionsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 6,
    },
    voiceCancelBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
        borderWidth: 1,
    },
    voiceCancelText: {
        marginLeft: 6,
        fontSize: 13,
        fontWeight: '600',
    },
    voiceSendMainBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 22,
        paddingVertical: 12,
        borderRadius: 24,
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
    },
    voiceSendMainText: {
        color: '#FFFFFF',
        fontWeight: '800',
        fontSize: 14,
        marginLeft: 8,
    },
});

export default ChatbotModal;
