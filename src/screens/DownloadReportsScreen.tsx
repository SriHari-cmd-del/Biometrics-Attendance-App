import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    Alert,
    Modal,
    Animated,
    FlatList,
    Share,
    Platform,
    PermissionsAndroid,
} from 'react-native';
import { useAppTheme } from '../core/theme';
import { useNavigation } from '@react-navigation/native';
import Icon from '../components/ui/AppIcon';
import { Employee } from '../api/types';
import { DailyAttendanceRecord } from '../api/types';
import { useAppSelector } from '../state/hooks';
import { apiClient } from '../api/client';
import { ENDPOINTS } from '../api/endpoint';
import RNFS from 'react-native-fs';
import FileViewer from 'react-native-file-viewer';
import XLSX from 'xlsx-js-style';

const ALL_EMPLOYEES_OPTION: Employee = {
    id: 'all',
    name: 'All Subordinates',
    designation: 'All',
    department: 'All',
    status: 'Active',
    email: '',
    phone: '',
    avatarColor: '#3B82F6',
    verificationMode: 'Face',
};

const getCurrentMonthString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
};

// ---------------------------------------------------------------------------
// New: calendar helpers (pure JS, no extra dependencies) + colorful theming
// maps for report types / formats. None of the existing helpers above were
// touched.
// ---------------------------------------------------------------------------

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WEEKDAY_LONG = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const pad2 = (n: number) => String(n).padStart(2, '0');

const formatMonthLabel = (monthStr: string) => {
    const [y, m] = monthStr.split('-').map(Number);
    if (!y || !m) return monthStr;
    return `${MONTH_NAMES[m - 1]} ${y}`;
};

const formatDateLabel = (dateStr: string) => {
    try {
        const d = new Date(`${dateStr}T00:00:00`);
        if (isNaN(d.getTime())) return dateStr;
        return `${WEEKDAY_LONG[d.getDay()]}, ${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`;
    } catch {
        return dateStr;
    }
};

const getCalendarCells = (year: number, month: number) => {
    // month is 1-12
    const firstWeekday = new Date(year, month - 1, 1).getDay();
    const totalDays = new Date(year, month, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
};

interface MonthlySummaryRow {
    employeeId: string;
    employeeName: string;
    present: number;
    absent: number;
    late: number;
    weeklyOff: number;
    totalDays: number;
}



// Colorful accents per report type / format — purely presentational.
const REPORT_TYPE_COLORS: Record<string, string> = {
    'Daily Subordinates Report': '#3B82F6',
    'Monthly Employee Report': '#8B5CF6',
    'Monthly Subordinates Report': '#10B981',
};

const FORMAT_COLORS: Record<string, string> = {
    PDF: '#EF4444',
    EXCEL: '#10B981',
    CSV: '#F59E0B',
};

const STATUS_COLOR_KEYS: Record<string, 'error' | 'subText' | 'warning' | 'success'> = {
    ABSENT: 'error',
    'W-OFF': 'subText',
    LATE: 'warning',
    PRESENT: 'success',
};

// ---------------------------------------------------------------------------
// On-device Excel workbook builders and styles (xlsx-js-style)
// Styled to match the screenshot: merged titles, SCOTO company info, printed date,
// colored status badges, NS shift value, duration, and proper column alignment.
// ---------------------------------------------------------------------------

const THIN_BORDER = {
    top: { style: 'thin', color: { rgb: 'D9D9D9' } },
    bottom: { style: 'thin', color: { rgb: 'D9D9D9' } },
    left: { style: 'thin', color: { rgb: 'D9D9D9' } },
    right: { style: 'thin', color: { rgb: 'D9D9D9' } },
};

const titleStyle = {
    font: { name: 'Arial', sz: 14, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: '1B365D' } },
    alignment: { horizontal: 'center', vertical: 'center' },
};

const subtitleStyle = {
    font: { name: 'Arial', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: '1B365D' } },
    alignment: { horizontal: 'center', vertical: 'center' },
};

const labelStyle = {
    font: { name: 'Arial', sz: 10, bold: true, color: { rgb: '000000' } },
    alignment: { horizontal: 'left', vertical: 'center' },
};

const valueStyle = {
    font: { name: 'Arial', sz: 10, color: { rgb: '000000' } },
    alignment: { horizontal: 'left', vertical: 'center' },
};

const headerCellStyle = {
    font: { name: 'Arial', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
    fill: { patternType: 'solid', fgColor: { rgb: '1B365D' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: THIN_BORDER,
};

const dataCellStyle = {
    font: { name: 'Arial', sz: 10, color: { rgb: '000000' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: THIN_BORDER,
};

const leftDataCellStyle = {
    font: { name: 'Arial', sz: 10, color: { rgb: '000000' } },
    alignment: { horizontal: 'left', vertical: 'center' },
    border: THIN_BORDER,
};

const statusPresentStyle = {
    font: { name: 'Arial', sz: 10, color: { rgb: '006100' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'C6EFCE' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: THIN_BORDER,
};

const statusAbsentStyle = {
    font: { name: 'Arial', sz: 10, color: { rgb: '9C0006' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FFC7CE' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: THIN_BORDER,
};

const statusWeeklyOffStyle = {
    font: { name: 'Arial', sz: 10, color: { rgb: '595959' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'EAEAEA' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: THIN_BORDER,
};

const statusOnLeaveStyle = {
    font: { name: 'Arial', sz: 10, color: { rgb: '1F4E78' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'DDEBF7' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: THIN_BORDER,
};

const remarksYellowStyle = {
    font: { name: 'Arial', sz: 10, color: { rgb: '9C6500' } },
    fill: { patternType: 'solid', fgColor: { rgb: 'FFEB9C' } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: THIN_BORDER,
};

const getPrintedOnString = () => {
    const d = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${months[d.getMonth()]} ${d.getDate()} ${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const buildMonthlySheet = (
    employeeId: string,
    employeeName: string,
    department: string,
    selectedMonth: string,
    dailyRecords: DailyAttendanceRecord[],
    formatTimeStringHelper: (iso: string | null) => string
) => {
    const [year, month] = selectedMonth.split('-').map(Number);
    const numDays = new Date(year, month, 0).getDate();
    const monthNamesShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dateRangeStr = `01-${monthNamesShort[month - 1]}-${year} To ${String(numDays).padStart(2, '0')}-${monthNamesShort[month - 1]}-${year}`;
    const printedOnStr = getPrintedOnString();

    const ws: any = {};
    const maxRows = 8 + numDays;
    const maxCols = 7;

    const setCell = (r: number, c: number, value: string | number, style: any = {}) => {
        const ref = XLSX.utils.encode_cell({ r, c });
        ws[ref] = { v: value, t: typeof value === 'number' ? 'n' : 's', s: style };
    };

    for (let r = 0; r < maxRows; r++) {
        for (let c = 0; c < maxCols; c++) {
            const ref = XLSX.utils.encode_cell({ r, c });
            ws[ref] = { v: '', t: 's', s: {} };
        }
    }

    for (let c = 0; c < maxCols; c++) {
        setCell(0, c, c === 0 ? "Monthly Attendance Report" : "", titleStyle);
        setCell(1, c, c === 0 ? dateRangeStr : "", subtitleStyle);
    }

    ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 6 } },
    ];

    setCell(3, 0, "Company:", labelStyle);
    setCell(3, 1, "SCOTO", valueStyle);
    setCell(3, 5, "Printed On :", { ...labelStyle, alignment: { horizontal: 'right' } });
    setCell(3, 6, printedOnStr, valueStyle);

    setCell(4, 0, "Department:", labelStyle);
    setCell(4, 1, department || "Default", valueStyle);

    setCell(5, 0, "Employee Code:", labelStyle);
    setCell(5, 1, employeeId, valueStyle);
    setCell(5, 2, "Employee Name:", labelStyle);
    setCell(5, 3, employeeName, valueStyle);

    const headers = ["Date", "In Time", "Out Time", "Shift", "Total Duration", "Status", "Remarks"];
    headers.forEach((h, c) => {
        setCell(7, c, h, headerCellStyle);
    });

    for (let d = 1; d <= numDays; d++) {
        const dateStrObj = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const record = dailyRecords.find(r => r.date === dateStrObj);

        const formattedDate = `${String(d).padStart(2, '0')}-${monthNamesShort[month - 1]}-${year}`;
        let inTime = "";
        let outTime = "";
        let duration = "00:00";
        let status: 'Present' | 'Absent' | 'Weekly-Off' | 'On-Leave' = 'Absent';

        const dateObj = new Date(year, month - 1, d);
        const isSunday = dateObj.getDay() === 0;
        if (isSunday) {
            status = 'Weekly-Off';
        }

        let remarks = "";

        if (record) {
            status = record.status;
            if (record.firstIn) {
                inTime = formatTimeStringHelper(record.firstIn);
            }
            if (record.lastOut) {
                outTime = formatTimeStringHelper(record.lastOut);
            }
            if (record.totalWorkMinutes > 0) {
                const hrs = Math.floor(record.totalWorkMinutes / 60);
                const mins = record.totalWorkMinutes % 60;
                duration = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
            }

            if (record.isLate && record.isEarlyExit) {
                remarks = "Late & Early";
            } else if (record.isLate) {
                remarks = "Late Entry";
            } else if (record.isEarlyExit) {
                remarks = "Early Exit";
            }
        }

        const dataRowIdx = 8 + d - 1;

        let currentStatusStyle = dataCellStyle;
        if (status === 'Present') currentStatusStyle = statusPresentStyle;
        else if (status === 'Absent') currentStatusStyle = statusAbsentStyle;
        else if (status === 'Weekly-Off') currentStatusStyle = statusWeeklyOffStyle;
        else if (status === 'On-Leave') currentStatusStyle = statusOnLeaveStyle;

        let currentRemarksStyle = leftDataCellStyle;
        if (remarks.includes('Late') || remarks.includes('Early')) {
            currentRemarksStyle = remarksYellowStyle;
        }

        setCell(dataRowIdx, 0, formattedDate, dataCellStyle);
        setCell(dataRowIdx, 1, inTime, dataCellStyle);
        setCell(dataRowIdx, 2, outTime, dataCellStyle);
        setCell(dataRowIdx, 3, "NS", dataCellStyle);
        setCell(dataRowIdx, 4, duration, dataCellStyle);
        setCell(dataRowIdx, 5, status === 'Weekly-Off' ? 'WeeklyOff' : status, currentStatusStyle);
        setCell(dataRowIdx, 6, remarks, currentRemarksStyle);
    }

    ws['!cols'] = [14, 11, 11, 8, 15, 12, 16].map(w => ({ wch: w }));

    const rowHeights = [];
    rowHeights[0] = { hpt: 26 };
    rowHeights[1] = { hpt: 18 };
    rowHeights[2] = { hpt: 8 };
    rowHeights[3] = { hpt: 20 };
    rowHeights[4] = { hpt: 20 };
    rowHeights[5] = { hpt: 20 };
    rowHeights[6] = { hpt: 8 };
    rowHeights[7] = { hpt: 22 };
    for (let r = 8; r < maxRows; r++) {
        rowHeights[r] = { hpt: 18 };
    }
    ws['!rows'] = rowHeights;

    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxRows - 1, c: maxCols - 1 } });

    return ws;
};

const buildDailySheet = (
    dateStr: string,
    dailyRecords: DailyAttendanceRecord[],
    formatTimeStringHelper: (iso: string | null) => string,
    formatDateLabelHelper: (date: string) => string
) => {
    const ws: any = {};
    const maxRows = 6 + dailyRecords.length;
    const maxCols = 10;
    const dateLabelStr = formatDateLabelHelper(dateStr);
    const printedOnStr = getPrintedOnString();

    const setCell = (r: number, c: number, value: string | number, style: any = {}) => {
        const ref = XLSX.utils.encode_cell({ r, c });
        ws[ref] = { v: value, t: typeof value === 'number' ? 'n' : 's', s: style };
    };

    for (let r = 0; r < maxRows; r++) {
        for (let c = 0; c < maxCols; c++) {
            const ref = XLSX.utils.encode_cell({ r, c });
            ws[ref] = { v: '', t: 's', s: {} };
        }
    }

    for (let c = 0; c < maxCols; c++) {
        setCell(0, c, c === 0 ? "Daily Subordinates Attendance Report" : "", titleStyle);
        setCell(1, c, c === 0 ? `Date: ${dateLabelStr}` : "", subtitleStyle);
    }

    ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 9 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 9 } },
    ];

    setCell(3, 0, "Company:", labelStyle);
    setCell(3, 1, "SCOTO", valueStyle);
    setCell(3, 8, "Printed On :", { ...labelStyle, alignment: { horizontal: 'right' } });
    setCell(3, 9, printedOnStr, valueStyle);

    const headers = ["Emp Code", "Employee Name", "Department", "Designation", "In Time", "Out Time", "Shift", "Duration", "Status", "Remarks"];
    headers.forEach((h, c) => {
        setCell(5, c, h, headerCellStyle);
    });

    dailyRecords.forEach((rec, idx) => {
        const rIdx = 6 + idx;

        let inTime = "";
        let outTime = "";
        let duration = "00:00";
        if (rec.firstIn) inTime = formatTimeStringHelper(rec.firstIn);
        if (rec.lastOut) outTime = formatTimeStringHelper(rec.lastOut);

        if (rec.totalWorkMinutes > 0) {
            const hrs = Math.floor(rec.totalWorkMinutes / 60);
            const mins = rec.totalWorkMinutes % 60;
            duration = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
        }

        let remarks = "";
        if (rec.isLate && rec.isEarlyExit) {
            remarks = "Late & Early";
        } else if (rec.isLate) {
            remarks = "Late Entry";
        } else if (rec.isEarlyExit) {
            remarks = "Early Exit";
        }

        let currentStatusStyle = dataCellStyle;
        if (rec.status === 'Present') currentStatusStyle = statusPresentStyle;
        else if (rec.status === 'Absent') currentStatusStyle = statusAbsentStyle;
        else if (rec.status === 'Weekly-Off') currentStatusStyle = statusWeeklyOffStyle;
        else if (rec.status === 'On-Leave') currentStatusStyle = statusOnLeaveStyle;

        let currentRemarksStyle = leftDataCellStyle;
        if (remarks.includes('Late') || remarks.includes('Early')) {
            currentRemarksStyle = remarksYellowStyle;
        }

        setCell(rIdx, 0, rec.employeeId, dataCellStyle);
        setCell(rIdx, 1, rec.employeeName, leftDataCellStyle);
        setCell(rIdx, 2, rec.department || "Operations", leftDataCellStyle);
        setCell(rIdx, 3, rec.designation || "Staff", leftDataCellStyle);
        setCell(rIdx, 4, inTime, dataCellStyle);
        setCell(rIdx, 5, outTime, dataCellStyle);
        setCell(rIdx, 6, "NS", dataCellStyle);
        setCell(rIdx, 7, duration, dataCellStyle);
        setCell(rIdx, 8, rec.status === 'Weekly-Off' ? 'WeeklyOff' : rec.status, currentStatusStyle);
        setCell(rIdx, 9, remarks, currentRemarksStyle);
    });

    ws['!cols'] = [12, 20, 16, 16, 11, 11, 8, 12, 12, 16].map(w => ({ wch: w }));

    const rowHeights = [];
    rowHeights[0] = { hpt: 26 };
    rowHeights[1] = { hpt: 18 };
    rowHeights[2] = { hpt: 8 };
    rowHeights[3] = { hpt: 20 };
    rowHeights[4] = { hpt: 8 };
    rowHeights[5] = { hpt: 22 };
    for (let r = 6; r < maxRows; r++) {
        rowHeights[r] = { hpt: 18 };
    }
    ws['!rows'] = rowHeights;

    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxRows - 1, c: maxCols - 1 } });

    return ws;
};

export const DownloadReportsScreen = () => {
    const { theme } = useAppTheme();
    const navigation = useNavigation<any>();

    const user = useAppSelector((state) => state.auth.user);
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [selectedEmp, setSelectedEmp] = useState<Employee | null>(ALL_EMPLOYEES_OPTION);
    const [empModalVisible, setEmpModalVisible] = useState(false);
    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
    const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthString());

    // Form selections
    const [reportType, setReportType] = useState('Daily Subordinates Report');
    const [dateRange, setDateRange] = useState('Today');
    const [department, setDepartment] = useState('All');
    const [format, setFormat] = useState<'PDF' | 'EXCEL' | 'CSV'>('EXCEL');

    // Dropdown toggles
    const [typeDropdown, setTypeDropdown] = useState(false);
    const [deptDropdown, setDeptDropdown] = useState(false);

    // Download simulation state
    const [downloading, setDownloading] = useState(false);
    const [downloadProgress, setDownloadProgress] = useState(0);
    const [downloadStage, setDownloadStage] = useState<'compiling' | 'saving' | 'done'>('compiling');
    const [successModalVisible, setSuccessModalVisible] = useState(false);
    const [previewVisible, setPreviewVisible] = useState(false);
    const [previewDailyRecords, setPreviewDailyRecords] = useState<DailyAttendanceRecord[]>([]);
    const [previewMonthlyRecords, setPreviewMonthlyRecords] = useState<MonthlySummaryRow[]>([]);

    const dailyRecords = previewDailyRecords;
    const monthlyRecords = previewMonthlyRecords;

    // In-app notification banner (notifee-style toast simulation)
    const [notifVisible, setNotifVisible] = useState(false);
    const notifAnim = useRef(new Animated.Value(-100)).current;

    // --- New: calendar picker state ---
    const today = new Date();
    const [datePickerVisible, setDatePickerVisible] = useState(false);
    const [monthPickerVisible, setMonthPickerVisible] = useState(false);
    const [calYear, setCalYear] = useState(today.getFullYear());
    const [calMonth, setCalMonth] = useState(today.getMonth() + 1);
    const [pickerYear, setPickerYear] = useState(today.getFullYear());

    const reportTypes = ['Daily Subordinates Report', 'Monthly Employee Report', 'Monthly Subordinates Report'];
    const dateRanges = ['Today', 'Yesterday', 'Current Week', 'Current Month', 'Custom Range'];
    const departments = ['All', 'Engineering', 'Human Resources', 'Sales', 'Operations', 'Marketing', 'Finance'];

    const getAvatarColor = (name: string) => {
        const colors = ['#F87171', '#60A5FA', '#34D399', '#FBBF24', '#818CF8', '#A78BFA'];
        let hash = 0;
        for (let i = 0; i < name.length; i++) {
            hash = name.charCodeAt(i) + ((hash << 5) - hash);
        }
        const index = Math.abs(hash % colors.length);
        return colors[index];
    };

    // Fetch subordinates list on mount
    useEffect(() => {
        const fetchSubordinates = async () => {
            const reportPersonId = user?.EmployeeCode || user?.EmployeeId || user?.id;
            if (!reportPersonId) return;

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
                        department: emp.DepartmentSName || 'Operations',
                        status: emp.Status === 'Working' ? 'Active' : 'Inactive',
                        email: emp.Email || 'N/A',
                        phone: emp.ContactNo || 'N/A',
                        avatarColor: getAvatarColor(emp.EmployeeName || ''),
                        verificationMode: emp.EmployeeRFIDNumber ? 'RFID' : 'Face',
                    }));
                    const finalEmployeesList = [ALL_EMPLOYEES_OPTION, ...mappedEmployees];
                    setEmployees(finalEmployeesList);
                    setSelectedEmp(ALL_EMPLOYEES_OPTION);
                }
            } catch (error) {
                console.error('Fetch subordinates error in download reports:', error);
                Alert.alert('Error', 'Failed to fetch subordinates list');
                setEmployees([ALL_EMPLOYEES_OPTION]);
                setSelectedEmp(ALL_EMPLOYEES_OPTION);
            }
        };

        fetchSubordinates();
    }, [user]);
    // New: department-filtered employee list for the subordinate picker modal.
    const filteredEmployees = useMemo(() => {
        if (department === 'All') return employees;
        return employees.filter((e) => e.id === 'all' || e.department === department);
    }, [employees, department]);

    // New: quick stat counters for the colorful summary strip.
    const activeSubordinateCount = useMemo(
        () => employees.filter((e) => e.id !== 'all' && e.status === 'Active').length,
        [employees]
    );

    const getFileName = () => {
        const reportPersonId = user?.EmployeeCode || user?.EmployeeId || user?.id || 'export';
        if (reportType === 'Monthly Subordinates Report') {
            return `Monthly_Attendance_Report_Subordinates_${reportPersonId}_${selectedMonth}.xlsx`;
        } else if (reportType === 'Monthly Employee Report') {
            const empCode = selectedEmp?.id === 'all' ? 'All_Employees' : (selectedEmp?.id || 'export');
            return `Monthly_Attendance_Report_${empCode}_${selectedMonth}.xlsx`;
        } else {
            return `Daily_Subordinates_Report_${reportPersonId}_${selectedDate}.xlsx`;
        }
    };

    const fileName = getFileName();
    const activeAccentColor = REPORT_TYPE_COLORS[reportType] || theme.colors.primary;
    const isMonthlyReport = reportType !== 'Daily Subordinates Report';

    const showNotification = () => {
        setNotifVisible(true);
        Animated.sequence([
            Animated.spring(notifAnim, { toValue: 0, useNativeDriver: true, friction: 8 }),
            Animated.delay(3200),
            Animated.timing(notifAnim, { toValue: -100, duration: 300, useNativeDriver: true }),
        ]).start(() => setNotifVisible(false));

        // --- Real integration point ---
        // If using notifee, this is where you'd call:
        // await notifee.displayNotification({
        //   title: 'Export Complete',
        //   body: `${fileName} is ready`,
        //   android: { channelId, pressAction: { id: 'default' } },
        // });
    };

    const [downloadedFilePath, setDownloadedFilePath] = useState<string | null>(null);



    // Same permission pattern as YarnBulkAndSampleReport.downloadExcel
    const requestStoragePermission = async () => {
        if (Platform.OS !== 'android') return true;
        if (Platform.Version >= 33) return true;
        const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
            { title: 'Storage Permission Required', message: 'Allow storage access to download the Excel file', buttonPositive: 'Allow' }
        );
        return granted === PermissionsAndroid.RESULTS.GRANTED;
    };



    const triggerDownload = async () => {
        const hasPermission = await requestStoragePermission();
        if (!hasPermission) {
            Alert.alert('Permission Required', 'Please allow storage permission to download the report.');
            return;
        }

        const destDir = Platform.OS === 'android' ? RNFS.DownloadDirectoryPath : RNFS.DocumentDirectoryPath;
        const targetPath = `${destDir}/${fileName}`;

        setDownloading(true);
        setDownloadProgress(10);
        setDownloadStage('compiling');

        try {
            const workbook = XLSX.utils.book_new();

            if (reportType === 'Daily Subordinates Report') {
                const reportPersonId = user?.EmployeeCode || user?.EmployeeId || user?.id;
                let dailyRecordsList: DailyAttendanceRecord[] = [];
                const response = await apiClient.get(
                    `${ENDPOINTS.GET_SUBORDINATES_ATTENDANCE}?reportPersonId=${reportPersonId}&date=${selectedDate}`
                );
                const resData = response.data;
                if (resData.success && Array.isArray(resData.data)) {
                    dailyRecordsList = resData.data;
                } else {
                    throw new Error(resData.message || 'Failed to fetch subordinates daily attendance.');
                }

                setPreviewDailyRecords(dailyRecordsList);
                setPreviewMonthlyRecords([]);

                setDownloadProgress(60);
                setDownloadStage('saving');

                const ws = buildDailySheet(selectedDate, dailyRecordsList, formatTimeString, formatDateLabel);
                XLSX.utils.book_append_sheet(workbook, ws, 'Daily Report');

            } else if (reportType === 'Monthly Employee Report' && selectedEmp?.id !== 'all') {
                const employeeId = selectedEmp?.id || '';
                const employeeName = selectedEmp?.name || '';
                const empDept = selectedEmp?.department || 'Operations';
                let dailyRecordsList: DailyAttendanceRecord[] = [];
                const response = await apiClient.get(
                    `${ENDPOINTS.GET_MONTHLY_ATTENDANCE}?employeeCode=${employeeId}&month=${selectedMonth}`
                );
                const resData = response.data;
                if (resData.success) {
                    dailyRecordsList = resData.dailyRecords || [];
                } else {
                    throw new Error(resData.message || 'Failed to fetch monthly attendance.');
                }

                setPreviewDailyRecords([]);
                const singleSummary: MonthlySummaryRow = {
                    employeeId: employeeId,
                    employeeName: employeeName,
                    present: 0,
                    absent: 0,
                    late: 0,
                    weeklyOff: 0,
                    totalDays: dailyRecordsList.length,
                };
                dailyRecordsList.forEach((rec) => {
                    if (rec.status === 'Absent') singleSummary.absent += 1;
                    else if (rec.status === 'Weekly-Off') singleSummary.weeklyOff += 1;
                    else if (rec.isLate) singleSummary.late += 1;
                    else singleSummary.present += 1;
                });
                setPreviewMonthlyRecords([singleSummary]);

                setDownloadProgress(60);
                setDownloadStage('saving');

                const ws = buildMonthlySheet(employeeId, employeeName, empDept, selectedMonth, dailyRecordsList, formatTimeString);
                const cleanSheetTitle = `${employeeId}_${employeeName.replace(/[^a-zA-Z0-9]/g, '')}`.substring(0, 30);
                XLSX.utils.book_append_sheet(workbook, ws, cleanSheetTitle || 'Monthly Report');

            } else {
                // Monthly Subordinates Report OR Monthly Employee Report (All Subordinates)
                const subordinates = employees.filter(e => e.id !== 'all');
                if (subordinates.length === 0) {
                    throw new Error('No subordinates found to export.');
                }

                setDownloadProgress(20);

                const totalSubs = subordinates.length;
                let completedCount = 0;
                const subordinatesSummaryList: MonthlySummaryRow[] = [];

                await Promise.all(subordinates.map(async (emp) => {
                    let dailyRecordsList: DailyAttendanceRecord[] = [];
                    const response = await apiClient.get(
                        `${ENDPOINTS.GET_MONTHLY_ATTENDANCE}?employeeCode=${emp.id}&month=${selectedMonth}`
                    );
                    const resData = response.data;
                    if (resData.success) {
                        dailyRecordsList = resData.dailyRecords || [];
                    } else {
                        throw new Error(resData.message || `Failed to fetch monthly attendance for ${emp.name}`);
                    }

                    const singleSummary: MonthlySummaryRow = {
                        employeeId: emp.id,
                        employeeName: emp.name,
                        present: 0,
                        absent: 0,
                        late: 0,
                        weeklyOff: 0,
                        totalDays: dailyRecordsList.length,
                    };
                    dailyRecordsList.forEach((rec) => {
                        if (rec.status === 'Absent') singleSummary.absent += 1;
                        else if (rec.status === 'Weekly-Off') singleSummary.weeklyOff += 1;
                        else if (rec.isLate) singleSummary.late += 1;
                        else singleSummary.present += 1;
                    });
                    subordinatesSummaryList.push(singleSummary);

                    completedCount++;
                    const progressVal = 20 + Math.round((completedCount / totalSubs) * 50);
                    setDownloadProgress(progressVal);

                    const ws = buildMonthlySheet(emp.id, emp.name, emp.department, selectedMonth, dailyRecordsList, formatTimeString);
                    const cleanSheetTitle = `${emp.id}_${emp.name.replace(/[^a-zA-Z0-9]/g, '')}`.substring(0, 30);
                    XLSX.utils.book_append_sheet(workbook, ws, cleanSheetTitle || `Monthly_${emp.id}`);
                }));

                setPreviewDailyRecords([]);
                setPreviewMonthlyRecords(subordinatesSummaryList);

                setDownloadProgress(80);
                setDownloadStage('saving');
            }

            const workbookBase64 = XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' });
            await RNFS.writeFile(targetPath, workbookBase64, 'base64');

            setDownloadStage('done');
            setDownloadedFilePath(targetPath);

            if (Platform.OS === 'android') {
                await RNFS.scanFile(targetPath);
            }

            setDownloadProgress(100);

            setTimeout(() => {
                setDownloading(false);
                setSuccessModalVisible(true);
                showNotification();
            }, 400);
        } catch (error: any) {
            setDownloading(false);
            console.error('Download error:', error);
            Alert.alert('Download Failed', error.message || 'Could not generate Excel file.');
        }
    };

    const openExcel = async (filePath: string) => {
        try {
            await FileViewer.open(filePath, {
                showOpenWithDialog: true,
            });
        } catch {
            Alert.alert(
                'Open Failed',
                'No app found to open Excel (.xlsx) files. Please install Google Sheets or Microsoft Excel from the Play Store/App Store to view this file.'
            );
        }
    };

    const handleDownloadToDevice = () => {
        setSuccessModalVisible(false);
        if (downloadedFilePath) {
            Alert.alert('Saved to Device', `Report saved successfully to downloads folder:\n${fileName}`);
        } else {
            Alert.alert('Error', 'No downloaded report found.');
        }
    };

    const handleOpen = () => {
        if (downloadedFilePath) {
            openExcel(downloadedFilePath);
        } else {
            Alert.alert('Error', 'No downloaded report found.');
        }
    };

    const handleShare = async () => {
        if (downloadedFilePath) {
            try {
                await Share.share({
                    url: 'file://' + downloadedFilePath,
                    message: `ESSL Attendance Report: ${fileName}`,
                    title: fileName,
                });
            } catch {
                Alert.alert('Error', 'Failed to share report.');
            }
        } else {
            Alert.alert('Error', 'No downloaded report found.');
        }
    };

    const formatTimeString = (isoString: string | null) => {
        if (!isoString) return '--:--';
        try {
            const date = new Date(isoString);
            return date.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
            });
        } catch {
            return '--:--';
        }
    };

    // --- New: calendar picker handlers ---
    const openDatePicker = () => {
        const [y, m] = selectedDate.split('-').map(Number);
        setCalYear(y || today.getFullYear());
        setCalMonth(m || today.getMonth() + 1);
        setDatePickerVisible(true);
    };

    const openMonthPicker = () => {
        const [y] = selectedMonth.split('-').map(Number);
        setPickerYear(y || today.getFullYear());
        setMonthPickerVisible(true);
    };

    const handleSelectDay = (day: number) => {
        const dateStr = `${calYear}-${pad2(calMonth)}-${pad2(day)}`;
        setSelectedDate(dateStr);
        setDateRange('Custom Range');
        setDatePickerVisible(false);
    };

    const shiftCalMonth = (delta: number) => {
        let m = calMonth + delta;
        let y = calYear;
        if (m > 12) { m = 1; y += 1; }
        if (m < 1) { m = 12; y -= 1; }
        setCalMonth(m);
        setCalYear(y);
    };

    const handleSelectMonth = (monthIndex: number) => {
        const monthStr = `${pickerYear}-${pad2(monthIndex + 1)}`;
        setSelectedMonth(monthStr);
        setMonthPickerVisible(false);
    };

    const applyQuickDateRange = (range: string) => {
        setDateRange(range);
        if (range === 'Today') {
            setSelectedDate(new Date().toISOString().split('T')[0]);
        } else if (range === 'Yesterday') {
            const y = new Date();
            y.setDate(y.getDate() - 1);
            setSelectedDate(y.toISOString().split('T')[0]);
        } else if (range === 'Custom Range') {
            openDatePicker();
        }
        // 'Current Week' / 'Current Month' simply tag the selection — the
        // underlying export continues to use selectedDate as before.
    };

    const renderDropdown = (
        label: string,
        currentValue: string,
        isOpen: boolean,
        toggle: () => void,
        options: string[],
        setValue: (val: string) => void,
        colorMap?: Record<string, string>
    ) => (
        <View style={styles.formGroup}>
            <Text style={[styles.formLabel, { color: theme.colors.subText }]}>{label}</Text>
            <TouchableOpacity
                style={[
                    styles.dropdownTrigger,
                    { backgroundColor: theme.colors.card, borderColor: isOpen ? theme.colors.primary : theme.colors.border },
                ]}
                onPress={toggle}
                activeOpacity={0.8}
            >
                <View style={styles.triggerContent}>
                    {colorMap && (
                        <View style={[styles.reportColorDot, { backgroundColor: colorMap[currentValue] || theme.colors.primary }]} />
                    )}
                    <Text style={[styles.dropdownTriggerText, { color: theme.colors.text }]}>{currentValue}</Text>
                </View>
                <View style={[styles.chevronWrap, { backgroundColor: theme.colors.primary + '12' }]}>
                    <Text style={{ fontSize: 12, color: theme.colors.primary, fontWeight: '800' }}>{isOpen ? '▲' : '▼'}</Text>
                </View>
            </TouchableOpacity>

            {isOpen && (
                <View style={[styles.dropdownOptions, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                    <ScrollView nestedScrollEnabled style={styles.dropdownScroll}>
                        {options.map((opt) => (
                            <TouchableOpacity
                                key={opt}
                                style={[
                                    styles.dropdownItem,
                                    {
                                        borderBottomColor: theme.colors.border,
                                        backgroundColor: opt === currentValue ? theme.colors.primary + '0C' : 'transparent',
                                    },
                                ]}
                                onPress={() => {
                                    setValue(opt);
                                    toggle();
                                }}
                                activeOpacity={0.7}
                            >
                                <View style={styles.triggerContent}>
                                    {colorMap && (
                                        <View style={[styles.reportColorDot, { backgroundColor: colorMap[opt] || theme.colors.primary }]} />
                                    )}
                                    <Text style={[
                                        styles.dropdownItemText,
                                        { color: opt === currentValue ? theme.colors.primary : theme.colors.text },
                                    ]}>
                                        {opt}
                                    </Text>
                                </View>
                                {opt === currentValue && <Icon name="checkmark" color={theme.colors.primary} size={14} />}
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>
            )}
        </View>
    );

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header — royal blue + gold, with new decorative color accents */}
            <View style={[styles.header, { backgroundColor: theme.colors.primary }]}>
                <View style={[styles.headerBlobOne, { backgroundColor: theme.colors.accent + '22' }]} />
                <View style={[styles.headerBlobTwo, { backgroundColor: activeAccentColor + '33' }]} />
                <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
                    <Icon name="back" color="#FFFFFF" size={22} />
                </TouchableOpacity>
                <View style={styles.headerTitleWrap}>
                    <Text style={styles.title}>Export Reports</Text>
                    <Text style={[styles.headerSub, { color: theme.colors.accent }]}>Excel Spreadsheet • {dateRange}</Text>
                </View>
                <View style={{ width: 40 }} />
            </View>

            {/* New: colorful quick-stats strip */}
            <View style={styles.statsStrip}>
                <View style={[styles.statChip, { backgroundColor: '#3B82F6' + '14', borderColor: '#3B82F6' + '30' }]}>
                    <Text style={[styles.statChipValue, { color: '#3B82F6' }]}>{Math.max(employees.length - 1, 0)}</Text>
                    <Text style={[styles.statChipLabel, { color: theme.colors.subText }]}>Subordinates</Text>
                </View>
                <View style={[styles.statChip, { backgroundColor: '#10B981' + '14', borderColor: '#10B981' + '30' }]}>
                    <Text style={[styles.statChipValue, { color: '#10B981' }]}>{activeSubordinateCount}</Text>
                    <Text style={[styles.statChipLabel, { color: theme.colors.subText }]}>Active</Text>
                </View>
                <View style={[styles.statChip, { backgroundColor: activeAccentColor + '14', borderColor: activeAccentColor + '30' }]}>
                    <Text style={[styles.statChipValue, { color: activeAccentColor }]} numberOfLines={1}>
                        {isMonthlyReport ? formatMonthLabel(selectedMonth) : 'Daily'}
                    </Text>
                    <Text style={[styles.statChipLabel, { color: theme.colors.subText }]}>Period</Text>
                </View>
            </View>

            {/* In-app Notification Banner (notifee-style) */}
            {notifVisible && (
                <Animated.View
                    style={[
                        styles.notifBanner,
                        {
                            backgroundColor: theme.colors.card,
                            borderColor: theme.colors.border,
                            transform: [{ translateY: notifAnim }],
                        },
                    ]}
                >
                    <View style={[styles.notifIconWrap, { backgroundColor: theme.colors.success + '15' }]}>
                        <Icon name="checkmark" color={theme.colors.success} size={18} />
                    </View>
                    <View style={styles.notifTextWrap}>
                        <Text style={[styles.notifTitle, { color: theme.colors.text }]}>Export complete</Text>
                        <Text style={[styles.notifBody, { color: theme.colors.subText }]} numberOfLines={1}>
                            {fileName} is ready
                        </Text>
                    </View>
                    <TouchableOpacity onPress={() => setNotifVisible(false)} hitSlop={10}>
                        <Icon name="close" color={theme.colors.subText} size={16} />
                    </TouchableOpacity>
                </Animated.View>
            )}

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Form Selector Block */}
                <View style={styles.formContainer}>
                    {renderDropdown('Report Category', reportType, typeDropdown, () => {
                        setTypeDropdown(!typeDropdown);
                        setDeptDropdown(false);
                    }, reportTypes, setReportType, REPORT_TYPE_COLORS)}

                    {reportType === 'Daily Subordinates Report' && (
                        <>
                            {/* New: colorful quick date-range chips */}
                            <View style={styles.formGroup}>
                                <Text style={[styles.formLabel, { color: theme.colors.subText }]}>Quick Range</Text>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                                    {dateRanges.map((range) => {
                                        const isActive = dateRange === range;
                                        return (
                                            <TouchableOpacity
                                                key={range}
                                                style={[
                                                    styles.rangeChip,
                                                    {
                                                        backgroundColor: isActive ? activeAccentColor : theme.colors.card,
                                                        borderColor: isActive ? activeAccentColor : theme.colors.border,
                                                    },
                                                ]}
                                                onPress={() => applyQuickDateRange(range)}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={[styles.rangeChipText, { color: isActive ? '#FFFFFF' : theme.colors.text }]}>
                                                    {range}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                            </View>

                            {/* Replaced free-text date entry with a calendar picker */}
                            <View style={styles.formGroup}>
                                <Text style={[styles.formLabel, { color: theme.colors.subText }]}>Report Date</Text>
                                <TouchableOpacity
                                    style={[styles.calendarTrigger, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                                    onPress={openDatePicker}
                                    activeOpacity={0.8}
                                >
                                    <View style={[styles.calendarIconWrap, { backgroundColor: activeAccentColor + '18' }]}>
                                        <Text style={{ fontSize: 15 }}>📅</Text>
                                    </View>
                                    <Text style={[styles.calendarTriggerText, { color: theme.colors.text }]}>
                                        {formatDateLabel(selectedDate)}
                                    </Text>
                                    <Text style={{ fontSize: 12, color: theme.colors.primary, fontWeight: '800' }}>▾</Text>
                                </TouchableOpacity>
                            </View>
                        </>
                    )}

                    {reportType === 'Monthly Employee Report' && (
                        <>
                            <View style={styles.formGroup}>
                                <Text style={[styles.formLabel, { color: theme.colors.subText }]}>Target Subordinate</Text>
                                <TouchableOpacity
                                    style={[styles.dropdownTrigger, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                                    onPress={() => setEmpModalVisible(true)}
                                    activeOpacity={0.8}
                                >
                                    <View style={styles.triggerContent}>
                                        <View style={[styles.avatarMini, { backgroundColor: selectedEmp?.avatarColor || '#9CA3AF' }]}>
                                            <Text style={styles.avatarMiniText}>
                                                {selectedEmp?.name ? selectedEmp.name.split(' ').map((n: string) => n[0]).join('') : ''}
                                            </Text>
                                        </View>
                                        <View style={styles.triggerText}>
                                            <Text style={[styles.empName, { color: theme.colors.text }]}>{selectedEmp?.name || 'Select Employee'}</Text>
                                            <Text style={[styles.empDept, { color: theme.colors.subText }]}>
                                                {selectedEmp ? (selectedEmp.id === 'all' ? 'All Departments' : `${selectedEmp.department} • ${selectedEmp.id}`) : ''}
                                            </Text>
                                        </View>
                                    </View>
                                    <View style={[styles.chevronWrap, { backgroundColor: theme.colors.primary + '12' }]}>
                                        <Text style={{ fontSize: 12, color: theme.colors.primary, fontWeight: '800' }}>▼</Text>
                                    </View>
                                </TouchableOpacity>
                            </View>

                            {/* New: department filter, narrows the subordinate picker above */}
                            {renderDropdown('Filter by Department', department, deptDropdown, () => {
                                setDeptDropdown(!deptDropdown);
                                setTypeDropdown(false);
                            }, departments, setDepartment)}
                        </>
                    )}

                    {(reportType === 'Monthly Employee Report' || reportType === 'Monthly Subordinates Report') && (
                        <View style={styles.formGroup}>
                            <Text style={[styles.formLabel, { color: theme.colors.subText }]}>Report Month</Text>
                            <TouchableOpacity
                                style={[styles.calendarTrigger, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                                onPress={openMonthPicker}
                                activeOpacity={0.8}
                            >
                                <View style={[styles.calendarIconWrap, { backgroundColor: activeAccentColor + '18' }]}>
                                    <Text style={{ fontSize: 15 }}>🗓️</Text>
                                </View>
                                <Text style={[styles.calendarTriggerText, { color: theme.colors.text }]}>
                                    {formatMonthLabel(selectedMonth)}
                                </Text>
                                <Text style={{ fontSize: 12, color: theme.colors.primary, fontWeight: '800' }}>▾</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* Employee Picker Modal */}
                    <Modal
                        visible={empModalVisible}
                        transparent={true}
                        animationType="fade"
                        onRequestClose={() => setEmpModalVisible(false)}
                    >
                        <TouchableOpacity
                            style={styles.modalOverlay}
                            activeOpacity={1}
                            onPress={() => setEmpModalVisible(false)}
                        >
                            <TouchableOpacity
                                style={[styles.modalContent, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                                activeOpacity={1}
                            >
                                <View style={[styles.modalHeader, { borderBottomColor: theme.colors.border }]}>
                                    <Text style={[styles.modalTitle, { color: theme.colors.text }]}>Select Subordinate</Text>
                                    <TouchableOpacity onPress={() => setEmpModalVisible(false)} style={styles.modalCloseBtn}>
                                        <Text style={{ color: theme.colors.text, fontSize: 18, fontWeight: 'bold' }}>×</Text>
                                    </TouchableOpacity>
                                </View>
                                <FlatList
                                    data={filteredEmployees}
                                    keyExtractor={(item) => item.id}
                                    renderItem={({ item }) => (
                                        <TouchableOpacity
                                            style={[styles.modalDropdownItem, { borderBottomColor: theme.colors.border }]}
                                            onPress={() => {
                                                setSelectedEmp(item);
                                                setEmpModalVisible(false);
                                            }}
                                            activeOpacity={0.7}
                                        >
                                            <View style={[styles.avatarMini, { backgroundColor: item.avatarColor }]}>
                                                <Text style={styles.avatarMiniText}>
                                                    {item.name.split(' ').map((n: string) => n[0]).join('')}
                                                </Text>
                                            </View>
                                            <View style={{ marginLeft: 12, flex: 1 }}>
                                                <Text style={[styles.itemEmpName, { color: theme.colors.text }]}>{item.name}</Text>
                                                <Text style={[styles.itemEmpId, { color: theme.colors.subText }]}>
                                                    {item.id === 'all' ? 'Export monthly report for all subordinates' : `${item.id} • ${item.department}`}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>
                                    )}
                                    ListEmptyComponent={
                                        <Text style={[styles.emptyListText, { color: theme.colors.subText }]}>
                                            No subordinates match this department filter.
                                        </Text>
                                    }
                                    contentContainerStyle={styles.modalListContent}
                                />
                            </TouchableOpacity>
                        </TouchableOpacity>
                    </Modal>

                    {/* New: Daily date calendar picker modal */}
                    <Modal
                        visible={datePickerVisible}
                        transparent={true}
                        animationType="fade"
                        onRequestClose={() => setDatePickerVisible(false)}
                    >
                        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setDatePickerVisible(false)}>
                            <TouchableOpacity
                                style={[styles.calendarCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                                activeOpacity={1}
                            >
                                <View style={[styles.calendarHeaderBar, { backgroundColor: activeAccentColor }]}>
                                    <TouchableOpacity onPress={() => shiftCalMonth(-1)} style={styles.calendarNavBtn} hitSlop={10}>
                                        <Text style={styles.calendarNavArrow}>‹</Text>
                                    </TouchableOpacity>
                                    <Text style={styles.calendarHeaderText}>{MONTH_NAMES[calMonth - 1]} {calYear}</Text>
                                    <TouchableOpacity onPress={() => shiftCalMonth(1)} style={styles.calendarNavBtn} hitSlop={10}>
                                        <Text style={styles.calendarNavArrow}>›</Text>
                                    </TouchableOpacity>
                                </View>

                                <View style={styles.weekdayRow}>
                                    {WEEKDAY_SHORT.map((w, idx) => (
                                        <Text key={`${w}-${idx}`} style={[styles.weekdayLabel, { color: theme.colors.subText }]}>{w}</Text>
                                    ))}
                                </View>

                                <View style={styles.calendarGrid}>
                                    {getCalendarCells(calYear, calMonth).map((day, idx) => {
                                        if (day === null) {
                                            return <View key={`empty-${idx}`} style={styles.calendarCell} />;
                                        }
                                        const dateStr = `${calYear}-${pad2(calMonth)}-${pad2(day)}`;
                                        const isSelected = dateStr === selectedDate;
                                        const isToday = dateStr === today.toISOString().split('T')[0];
                                        return (
                                            <TouchableOpacity
                                                key={dateStr}
                                                style={[
                                                    styles.calendarCell,
                                                    styles.calendarDayCell,
                                                    isSelected && { backgroundColor: activeAccentColor },
                                                    !isSelected && isToday && { borderWidth: 1.5, borderColor: activeAccentColor },
                                                ]}
                                                onPress={() => handleSelectDay(day)}
                                                activeOpacity={0.75}
                                            >
                                                <Text style={[
                                                    styles.calendarDayText,
                                                    { color: isSelected ? '#FFFFFF' : (isToday ? activeAccentColor : theme.colors.text) },
                                                ]}>
                                                    {day}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>

                                <TouchableOpacity
                                    style={[styles.calendarTodayBtn, { borderColor: activeAccentColor }]}
                                    onPress={() => {
                                        const nowStr = new Date().toISOString().split('T')[0];
                                        setSelectedDate(nowStr);
                                        setDateRange('Today');
                                        setDatePickerVisible(false);
                                    }}
                                    activeOpacity={0.8}
                                >
                                    <Text style={[styles.calendarTodayBtnText, { color: activeAccentColor }]}>Jump to Today</Text>
                                </TouchableOpacity>
                            </TouchableOpacity>
                        </TouchableOpacity>
                    </Modal>

                    {/* New: Month/Year picker modal for monthly reports */}
                    <Modal
                        visible={monthPickerVisible}
                        transparent={true}
                        animationType="fade"
                        onRequestClose={() => setMonthPickerVisible(false)}
                    >
                        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setMonthPickerVisible(false)}>
                            <TouchableOpacity
                                style={[styles.calendarCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                                activeOpacity={1}
                            >
                                <View style={[styles.calendarHeaderBar, { backgroundColor: activeAccentColor }]}>
                                    <TouchableOpacity onPress={() => setPickerYear((y) => y - 1)} style={styles.calendarNavBtn} hitSlop={10}>
                                        <Text style={styles.calendarNavArrow}>‹</Text>
                                    </TouchableOpacity>
                                    <Text style={styles.calendarHeaderText}>{pickerYear}</Text>
                                    <TouchableOpacity onPress={() => setPickerYear((y) => y + 1)} style={styles.calendarNavBtn} hitSlop={10}>
                                        <Text style={styles.calendarNavArrow}>›</Text>
                                    </TouchableOpacity>
                                </View>

                                <View style={styles.monthGrid}>
                                    {MONTH_SHORT.map((label, idx) => {
                                        const monthStr = `${pickerYear}-${pad2(idx + 1)}`;
                                        const isSelected = monthStr === selectedMonth;
                                        return (
                                            <TouchableOpacity
                                                key={label}
                                                style={[
                                                    styles.monthCell,
                                                    { borderColor: theme.colors.border, backgroundColor: theme.colors.inputBackground },
                                                    isSelected && { backgroundColor: activeAccentColor, borderColor: activeAccentColor },
                                                ]}
                                                onPress={() => handleSelectMonth(idx)}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={[styles.monthCellText, { color: isSelected ? '#FFFFFF' : theme.colors.text }]}>
                                                    {label}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </TouchableOpacity>
                        </TouchableOpacity>
                    </Modal>


                </View>

                {/* Generate Report Button */}
                <View style={styles.btnWrapper}>
                    <TouchableOpacity
                        style={[styles.downloadBtn, { backgroundColor: activeAccentColor, shadowColor: activeAccentColor }]}
                        onPress={triggerDownload}
                        activeOpacity={0.85}
                    >
                        <Icon name="download" color="#FFFFFF" size={18} />
                        <Text style={styles.downloadBtnText}>Compile and Export</Text>
                    </TouchableOpacity>
                </View>

                {/* Info Banner */}
                <View style={styles.infoBanner}>
                    <View style={[styles.bannerCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                        <View style={[styles.bannerAccentBar, { backgroundColor: theme.colors.info }]} />
                        <Icon name="info" color={theme.colors.info} size={18} />
                        <Text style={[styles.bannerText, { color: theme.colors.subText }]}>
                            Reports are auto-generated from local ESSL machine transaction logs. Check Device status page to sync latest logs.
                        </Text>
                    </View>
                </View>
            </ScrollView>

            {/* Downloading Progress Overlay Modal */}
            <Modal visible={downloading} transparent animationType="fade">
                <View style={styles.progressOverlay}>
                    <View style={[styles.progressCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                        <View style={[styles.progressAccentBar, { backgroundColor: activeAccentColor }]} />
                        <Text style={[styles.progressTitle, { color: theme.colors.text }]}>
                            {downloadStage === 'compiling' && 'Compiling Ledger...'}
                            {downloadStage === 'saving' && 'Saving File...'}
                            {downloadStage === 'done' && 'Finalizing...'}
                        </Text>
                        <Text style={[styles.progressDesc, { color: theme.colors.subText }]}>
                            Processing database records • {downloadProgress}%
                        </Text>

                        <View style={[styles.progressTrack, { backgroundColor: theme.colors.inputBackground }]}>
                            <View style={[styles.progressBar, { width: `${downloadProgress}%`, backgroundColor: activeAccentColor }]} />
                        </View>

                        <View style={styles.progressStagesRow}>
                            {(['compiling', 'saving', 'done'] as const).map((stage) => {
                                const stageOrder = { compiling: 0, saving: 1, done: 2 };
                                const isActive = stageOrder[downloadStage] >= stageOrder[stage];
                                return (
                                    <View key={stage} style={styles.progressStageItem}>
                                        <View style={[
                                            styles.progressStageDot,
                                            { backgroundColor: isActive ? activeAccentColor : theme.colors.border },
                                        ]} />
                                        <Text style={[
                                            styles.progressStageLabel,
                                            { color: isActive ? activeAccentColor : theme.colors.subText },
                                        ]}>
                                            {stage === 'compiling' ? 'Compile' : stage === 'saving' ? 'Save' : 'Done'}
                                        </Text>
                                    </View>
                                );
                            })}
                        </View>

                        <Text style={[styles.progressSub, { color: theme.colors.subText }]}>
                            Compiling {reportType} into {format} file format.
                        </Text>
                    </View>
                </View>
            </Modal>

            {/* Success Modal */}
            <Modal visible={successModalVisible} transparent animationType="slide">
                <View style={styles.progressOverlay}>
                    <View style={[styles.successCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                        <View style={[styles.successAccentBar, { backgroundColor: activeAccentColor }]} />
                        <View style={[styles.successIconWrapper, { backgroundColor: theme.colors.success + '15' }]}>
                            <Icon name="checkmark" color={theme.colors.success} size={40} />
                        </View>
                        <Text style={[styles.successTitle, { color: theme.colors.text }]}>Report Compiled!</Text>
                        <Text style={[styles.successDesc, { color: theme.colors.subText }]}>
                            "{fileName}" is ready to open, share, or save.
                        </Text>

                        <View style={styles.successActionsCol}>
                            <TouchableOpacity
                                style={[styles.successRowBtn, { backgroundColor: activeAccentColor }]}
                                onPress={handleDownloadToDevice}
                                activeOpacity={0.85}
                            >
                                <Icon name="download" color="#FFFFFF" size={16} />
                                <Text style={styles.successRowBtnTextWhite}>Download to Device</Text>
                            </TouchableOpacity>

                            <View style={styles.successRowSplit}>
                                <TouchableOpacity
                                    style={[styles.successHalfBtn, { borderColor: theme.colors.border, backgroundColor: theme.colors.inputBackground }]}
                                    onPress={handleOpen}
                                    activeOpacity={0.8}
                                >
                                    <Icon name="pdf" color={theme.colors.text} size={15} />
                                    <Text style={[styles.successHalfBtnText, { color: theme.colors.text }]}>Open</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.successHalfBtn, { borderColor: theme.colors.accent + '50', backgroundColor: theme.colors.accent + '12' }]}
                                    onPress={() => {
                                        handleShare();
                                        setSuccessModalVisible(false);
                                    }}
                                    activeOpacity={0.8}
                                >
                                    <Icon name="bell" color={theme.colors.accent} size={15} />
                                    <Text style={[styles.successHalfBtnText, { color: theme.colors.accent }]}>Share</Text>
                                </TouchableOpacity>
                            </View>

                            <TouchableOpacity
                                style={[styles.successPreviewLink]}
                                onPress={() => setPreviewVisible(true)}
                                activeOpacity={0.7}
                            >
                                <Text style={[styles.successPreviewLinkText, { color: activeAccentColor }]}>Preview document contents</Text>
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                            style={styles.closeModalLink}
                            onPress={() => setSuccessModalVisible(false)}
                        >
                            <Text style={[styles.closeLinkText, { color: theme.colors.subText }]}>Dismiss</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Preview Sheet Modal */}
            <Modal visible={previewVisible} transparent animationType="slide">
                <View style={styles.progressOverlay}>
                    <View style={[styles.previewCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                        <View style={[styles.previewHeader, { borderBottomColor: theme.colors.border }]}>
                            <Text style={[styles.previewTitle, { color: theme.colors.text }]}>Document Preview</Text>
                            <TouchableOpacity onPress={() => setPreviewVisible(false)}>
                                <Icon name="close" color={theme.colors.text} size={20} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={styles.previewContent}>
                            <View style={styles.pdfHeader}>
                                <Text style={[styles.pdfHeaderText, { color: activeAccentColor }]}>ESSL ATTENDANCE LEDGER REPORT</Text>
                                <Text style={styles.pdfHeaderSub}>
                                    {reportType === 'Monthly Subordinates Report'
                                        ? `All Subordinates Monthly Report • Month: ${formatMonthLabel(selectedMonth)}`
                                        : reportType === 'Monthly Employee Report'
                                            ? `Subordinate: ${selectedEmp?.name || 'All'} • Month: ${formatMonthLabel(selectedMonth)}`
                                            : `Subordinates Daily Report • Date: ${formatDateLabel(selectedDate)}`}
                                </Text>
                            </View>

                            {!isMonthlyReport ? (
                                // Daily Attendance Report header + rows
                                <View style={[styles.pdfTable, { borderColor: theme.colors.border }]}>
                                    <View style={[styles.pdfRow, { backgroundColor: activeAccentColor + '0F' }]}>
                                        <Text style={[styles.pdfColHeader, { color: activeAccentColor }]}>Emp ID</Text>
                                        <Text style={[styles.pdfColHeaderName, { color: activeAccentColor }]}>Name</Text>
                                        <Text style={[styles.pdfColHeader, { color: activeAccentColor }]}>In Time</Text>
                                        <Text style={[styles.pdfColHeader, { color: activeAccentColor }]}>Out Time</Text>
                                        <Text style={[styles.pdfColHeader, { color: activeAccentColor }]}>Status</Text>
                                    </View>

                                    {dailyRecords.slice(0, 6).map((rec) => {
                                        const isAbsent = rec.status === 'Absent';
                                        const isWeeklyOff = rec.status === 'Weekly-Off';
                                        const statusLabel = isAbsent ? 'ABSENT' : isWeeklyOff ? 'W-OFF' : rec.isLate ? 'LATE' : 'PRESENT';
                                        const statusColor = theme.colors[STATUS_COLOR_KEYS[statusLabel]];

                                        return (
                                            <View key={rec.employeeId} style={styles.pdfRow}>
                                                <Text style={styles.pdfCellText}>{rec.employeeId}</Text>
                                                <Text style={styles.pdfCellTextName}>{rec.employeeName}</Text>
                                                <Text style={styles.pdfCellText}>{formatTimeString(rec.firstIn)}</Text>
                                                <Text style={styles.pdfCellText}>{formatTimeString(rec.lastOut)}</Text>
                                                <View style={[styles.statusPill, { backgroundColor: statusColor + '18' }]}>
                                                    <Text style={[styles.statusPillText, { color: statusColor }]}>{statusLabel}</Text>
                                                </View>
                                            </View>
                                        );
                                    })}
                                </View>
                            ) : (
                                // Monthly Attendance Report header + aggregated rows
                                <View style={[styles.pdfTable, { borderColor: theme.colors.border }]}>
                                    <View style={[styles.pdfRow, { backgroundColor: activeAccentColor + '0F' }]}>
                                        <Text style={[styles.pdfColHeader, { color: activeAccentColor }]}>Emp ID</Text>
                                        <Text style={[styles.pdfColHeaderName, { color: activeAccentColor }]}>Name</Text>
                                        <Text style={[styles.pdfColHeaderSmall, { color: theme.colors.success }]}>Present</Text>
                                        <Text style={[styles.pdfColHeaderSmall, { color: theme.colors.error }]}>Absent</Text>
                                        <Text style={[styles.pdfColHeaderSmall, { color: theme.colors.warning }]}>Late</Text>
                                        <Text style={[styles.pdfColHeaderSmall, { color: theme.colors.subText }]}>W-Off</Text>
                                    </View>

                                    {monthlyRecords.length === 0 ? (
                                        <Text style={[styles.emptyListText, { color: theme.colors.subText }]}>
                                            No attendance data available for this month yet.
                                        </Text>
                                    ) : (
                                        monthlyRecords.slice(0, 8).map((rec) => (
                                            <View key={rec.employeeId} style={styles.pdfRow}>
                                                <Text style={styles.pdfCellText}>{rec.employeeId}</Text>
                                                <Text style={styles.pdfCellTextName}>{rec.employeeName}</Text>
                                                <Text style={[styles.pdfCellTextSmall, { color: theme.colors.success, fontWeight: '800' }]}>{rec.present}</Text>
                                                <Text style={[styles.pdfCellTextSmall, { color: theme.colors.error, fontWeight: '800' }]}>{rec.absent}</Text>
                                                <Text style={[styles.pdfCellTextSmall, { color: theme.colors.warning, fontWeight: '800' }]}>{rec.late}</Text>
                                                <Text style={[styles.pdfCellTextSmall, { color: theme.colors.subText, fontWeight: '800' }]}>{rec.weeklyOff}</Text>
                                            </View>
                                        ))
                                    )}
                                </View>
                            )}

                            <Text style={styles.pdfFooter}>ESSL Device Auditor Log Index • Page 1 of 1</Text>
                        </ScrollView>

                        <TouchableOpacity
                            style={[styles.pdfPrintBtn, { backgroundColor: activeAccentColor }]}
                            onPress={() => {
                                setPreviewVisible(false);
                                handleDownloadToDevice();
                            }}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.pdfPrintBtnText}>Download to Device</Text>
                        </TouchableOpacity>
                    </View>
                </View>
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
        paddingHorizontal: 12,
        paddingTop: 52,
        paddingBottom: 18,
        borderBottomLeftRadius: 22,
        borderBottomRightRadius: 22,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 6,
        overflow: 'hidden',
    },
    headerBlobOne: {
        position: 'absolute',
        width: 140,
        height: 140,
        borderRadius: 70,
        top: -60,
        right: -30,
    },
    headerBlobTwo: {
        position: 'absolute',
        width: 90,
        height: 90,
        borderRadius: 45,
        bottom: -40,
        left: -20,
    },

    backBtn: {
        width: 40,
        height: 40,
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
    },
    headerSub: {
        fontSize: 11,
        fontWeight: '600',
        marginTop: 2,
    },
    statsStrip: {
        flexDirection: 'row',
        paddingHorizontal: 20,
        marginTop: 14,
        gap: 10,
    },
    statChip: {
        flex: 1,
        borderRadius: 14,
        borderWidth: 1,
        paddingVertical: 10,
        alignItems: 'center',
    },
    statChipValue: {
        fontSize: 15,
        fontWeight: '800',
    },
    statChipLabel: {
        fontSize: 10,
        fontWeight: '600',
        marginTop: 2,
        textTransform: 'uppercase',
    },
    notifBanner: {
        position: 'absolute',
        top: 8,
        left: 16,
        right: 16,
        zIndex: 999,
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 16,
        borderWidth: 1,
        padding: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 16,
        elevation: 8,
    },
    notifIconWrap: {
        width: 34,
        height: 34,
        borderRadius: 11,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    notifTextWrap: {
        flex: 1,
    },
    notifTitle: {
        fontSize: 13,
        fontWeight: '800',
    },
    notifBody: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 1,
    },
    scrollContent: {
        paddingBottom: 40,
    },
    formContainer: {
        paddingHorizontal: 20,
        paddingTop: 20,
        zIndex: 100,
    },
    formGroup: {
        marginBottom: 16,
    },
    formLabel: {
        fontSize: 12,
        fontWeight: '700',
        textTransform: 'uppercase',
        marginBottom: 8,
    },
    dropdownTrigger: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderRadius: 16,
        borderWidth: 1,
    },
    dropdownTriggerText: {
        fontSize: 15,
        fontWeight: '700',
    },
    reportColorDot: {
        width: 9,
        height: 9,
        borderRadius: 5,
        marginRight: 9,
    },
    chevronWrap: {
        width: 26,
        height: 26,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    dropdownOptions: {
        borderRadius: 16,
        borderWidth: 1,
        marginTop: 6,
        maxHeight: 180,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 3,
    },
    dropdownScroll: {
        paddingVertical: 6,
    },
    dropdownItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderBottomWidth: 0.5,
    },
    dropdownItemText: {
        fontSize: 14,
        fontWeight: '600',
    },
    chipRow: {
        paddingRight: 8,
        gap: 8,
    },
    rangeChip: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 20,
        borderWidth: 1,
        marginRight: 8,
    },
    rangeChipText: {
        fontSize: 12,
        fontWeight: '700',
    },
    calendarTrigger: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 12,
        borderRadius: 16,
        borderWidth: 1,
    },
    calendarIconWrap: {
        width: 32,
        height: 32,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    calendarTriggerText: {
        flex: 1,
        fontSize: 14.5,
        fontWeight: '700',
    },
    calendarCard: {
        width: '90%',
        borderRadius: 24,
        borderWidth: 1,
        overflow: 'hidden',
        paddingBottom: 18,
    },
    calendarHeaderBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 18,
        paddingVertical: 16,
    },
    calendarNavBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: 'rgba(255,255,255,0.18)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    calendarNavArrow: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '800',
        marginTop: -2,
    },
    calendarHeaderText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '800',
    },
    weekdayRow: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        paddingTop: 14,
        paddingHorizontal: 10,
    },
    weekdayLabel: {
        width: 36,
        textAlign: 'center',
        fontSize: 11,
        fontWeight: '700',
    },
    calendarGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingHorizontal: 10,
        paddingTop: 6,
    },
    calendarCell: {
        width: `${100 / 7}%`,
        aspectRatio: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    calendarDayCell: {
        borderRadius: 999,
    },
    calendarDayText: {
        fontSize: 13,
        fontWeight: '700',
    },
    calendarTodayBtn: {
        alignSelf: 'center',
        marginTop: 14,
        paddingHorizontal: 18,
        paddingVertical: 9,
        borderRadius: 20,
        borderWidth: 1.5,
    },
    calendarTodayBtnText: {
        fontSize: 12.5,
        fontWeight: '800',
    },
    monthGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        padding: 16,
        justifyContent: 'space-between',
    },
    monthCell: {
        width: '31%',
        paddingVertical: 14,
        borderRadius: 14,
        borderWidth: 1,
        marginBottom: 12,
        alignItems: 'center',
    },
    monthCellText: {
        fontSize: 13,
        fontWeight: '800',
    },
    formatSelector: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 4,
    },
    formatBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 14,
        borderRadius: 14,
        borderWidth: 1,
        marginHorizontal: 4,
    },
    formatBtnText: {
        marginLeft: 8,
        fontSize: 13,
        fontWeight: '800',
    },
    btnWrapper: {
        paddingHorizontal: 24,
        marginTop: 28,
    },
    downloadBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        borderRadius: 18,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.25,
        shadowRadius: 10,
        elevation: 4,
    },
    downloadBtnText: {
        color: '#FFFFFF',
        fontWeight: '800',
        fontSize: 16,
        marginLeft: 10,
    },
    infoBanner: {
        paddingHorizontal: 20,
        marginTop: 24,
    },
    bannerCard: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        overflow: 'hidden',
    },
    bannerAccentBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: 4,
        bottom: 0,
    },
    bannerText: {
        marginLeft: 12,
        fontSize: 11,
        fontWeight: '600',
        flex: 1,
        lineHeight: 16,
    },
    progressOverlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
    },
    progressCard: {
        width: '82%',
        borderRadius: 24,
        borderWidth: 1,
        padding: 24,
        paddingTop: 28,
        alignItems: 'center',
        overflow: 'hidden',
    },
    progressAccentBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 4,
    },
    progressTitle: {
        fontSize: 18,
        fontWeight: '800',
    },
    progressDesc: {
        fontSize: 13,
        fontWeight: '600',
        marginTop: 4,
    },
    progressTrack: {
        width: '100%',
        height: 8,
        borderRadius: 4,
        marginVertical: 18,
        overflow: 'hidden',
    },
    progressBar: {
        height: '100%',
        borderRadius: 4,
    },
    progressStagesRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        width: '100%',
        marginBottom: 18,
    },
    progressStageItem: {
        alignItems: 'center',
        flex: 1,
    },
    progressStageDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginBottom: 4,
    },
    progressStageLabel: {
        fontSize: 10,
        fontWeight: '700',
    },
    progressSub: {
        fontSize: 11,
        fontWeight: '500',
        textAlign: 'center',
    },
    successCard: {
        width: '85%',
        borderRadius: 28,
        borderWidth: 1,
        padding: 28,
        paddingTop: 30,
        alignItems: 'center',
        overflow: 'hidden',
    },
    successAccentBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 4,
    },
    successIconWrapper: {
        width: 70,
        height: 70,
        borderRadius: 35,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
    },
    successTitle: {
        fontSize: 20,
        fontWeight: '800',
    },
    successDesc: {
        fontSize: 13,
        fontWeight: '600',
        textAlign: 'center',
        marginTop: 8,
        lineHeight: 20,
        marginBottom: 22,
    },
    successActionsCol: {
        width: '100%',
    },
    successRowBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 14,
        borderRadius: 14,
        marginBottom: 10,
    },
    successRowBtnTextWhite: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '800',
        marginLeft: 8,
    },
    successRowSplit: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    successHalfBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: 1,
        marginHorizontal: 4,
    },
    successHalfBtnText: {
        fontSize: 13,
        fontWeight: '700',
        marginLeft: 6,
    },
    successPreviewLink: {
        marginTop: 16,
        alignItems: 'center',
    },
    successPreviewLinkText: {
        fontSize: 12.5,
        fontWeight: '700',
    },
    closeModalLink: {
        marginTop: 14,
    },
    closeLinkText: {
        fontSize: 13,
        fontWeight: '700',
        textDecorationLine: 'underline',
    },
    previewCard: {
        width: '90%',
        height: '80%',
        borderRadius: 24,
        borderWidth: 1,
        padding: 20,
    },
    previewHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingBottom: 14,
        borderBottomWidth: 1,
    },
    previewTitle: {
        fontSize: 16,
        fontWeight: '800',
    },
    previewContent: {
        flex: 1,
        marginTop: 14,
    },
    pdfHeader: {
        alignItems: 'center',
        marginBottom: 16,
    },
    pdfHeaderText: {
        fontSize: 14,
        fontWeight: '900',
    },
    pdfHeaderSub: {
        fontSize: 11,
        color: '#64748B',
        marginTop: 2,
        fontWeight: '600',
    },
    pdfTable: {
        borderWidth: 1,
        borderRadius: 8,
        overflow: 'hidden',
    },
    pdfRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 8,
        borderBottomWidth: 0.5,
        borderBottomColor: '#E2E8F0',
    },
    pdfColHeader: {
        flex: 1.2,
        fontSize: 10,
        fontWeight: '800',
    },
    pdfColHeaderName: {
        flex: 1.8,
        fontSize: 10,
        fontWeight: '800',
    },
    pdfColHeaderSmall: {
        flex: 0.9,
        fontSize: 10,
        fontWeight: '800',
        textAlign: 'center',
    },
    pdfCellText: {
        flex: 1.2,
        fontSize: 10,
        color: '#334155',
        fontWeight: '600',
    },
    pdfCellTextName: {
        flex: 1.8,
        fontSize: 10,
        color: '#0F172A',
        fontWeight: '600',
    },
    pdfCellTextSmall: {
        flex: 0.9,
        fontSize: 11,
        textAlign: 'center',
    },
    statusPill: {
        flex: 1.2,
        borderRadius: 8,
        paddingVertical: 3,
        paddingHorizontal: 4,
        alignItems: 'center',
    },
    statusPillText: {
        fontSize: 9,
        fontWeight: '800',
    },
    pdfFooter: {
        fontSize: 9,
        color: '#94A3B8',
        textAlign: 'center',
        marginTop: 20,
        fontWeight: '600',
    },
    pdfPrintBtn: {
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        marginTop: 14,
    },
    pdfPrintBtnText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '800',
    },
    avatarMini: {
        width: 32,
        height: 32,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarMiniText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '800',
    },
    triggerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    triggerText: {
        marginLeft: 12,
    },
    empName: {
        fontSize: 14,
        fontWeight: '800',
    },
    empDept: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 2,
    },
    inputContainer: {
        borderRadius: 16,
        borderWidth: 1,
        paddingHorizontal: 16,
        paddingVertical: 4,
    },
    textInputVal: {
        fontSize: 15,
        fontWeight: '700',
        padding: 0,
        height: 48,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 20,
    },
    modalContent: {
        width: '100%',
        maxHeight: '65%',
        borderRadius: 24,
        padding: 20,
        borderWidth: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
        elevation: 10,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
        paddingBottom: 10,
        borderBottomWidth: 0.5,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '800',
    },
    modalCloseBtn: {
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    modalDropdownItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 0.5,
    },
    modalListContent: {
        paddingBottom: 10,
    },
    emptyListText: {
        fontSize: 12.5,
        fontWeight: '600',
        textAlign: 'center',
        paddingVertical: 24,
    },
    itemEmpName: {
        fontSize: 14,
        fontWeight: '800',
    },
    itemEmpId: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 2,
    },
});