import AsyncStorage from '@react-native-async-storage/async-storage';

export interface LeaveBalance {
    code: string;
    name: string;
    totalQuota: number;
    balance: number;
    desc: string;
}

export interface PermissionPolicy {
    maxMonthlyHours: number;
    usedHoursThisMonth: number;
    remainingHours: number;
}

export interface ApplicationRecord {
    id: string;
    type: 'Leave' | 'Permission';
    employeeCode: string;
    employeeName: string;
    department?: string;
    designation?: string;
    reportPersonId?: string;
    leaveType?: string;
    permissionType?: string;
    fromDate?: string;
    toDate?: string;
    date?: string;
    fromTime?: string;
    toTime?: string;
    isHalfDay?: boolean;
    session?: string;
    duration: string;
    durationHours?: number;
    reason: string;
    status: 'Pending' | 'Approved' | 'Rejected';
    appliedOn: string;
    approverRemarks?: string | null;
    isLateWaiver?: boolean;
}

const STORAGE_KEY_APPLICATIONS = 'APP_LEAVE_PERMISSION_APPLICATIONS_V2';
const STORAGE_KEY_BALANCES = 'APP_LEAVE_BALANCES_V2';

// 1 Casual Leave (CL) per month (12 days/yr)
export const DEFAULT_LEAVE_BALANCES: LeaveBalance[] = [
    { code: 'CL', name: 'Casual Leave (CL)', totalQuota: 12, balance: 1, desc: '1 day per month (12 days/yr)' },
    { code: 'SL', name: 'Sick Leave (SL)', totalQuota: 10, balance: 8, desc: 'Medical illness' },
    { code: 'EL', name: 'Earned Leave (EL)', totalQuota: 15, balance: 12, desc: 'Privilege annual' },
    { code: 'CO', name: 'Comp-Off', totalQuota: 5, balance: 2, desc: 'Holiday work credit' },
    { code: 'LOP', name: 'Loss of Pay', totalQuota: 0, balance: 0, desc: 'Unpaid leave' },
];

// Permission: 2.0 hours per month allowance
export const DEFAULT_PERMISSION_MAX_HOURS = 2.0;

const DEFAULT_INITIAL_APPLICATIONS: ApplicationRecord[] = [
    {
        id: 'REQ-2026-001',
        type: 'Permission',
        employeeCode: '1001',
        employeeName: 'Sample Employee',
        department: 'Operations',
        reportPersonId: '1014',
        permissionType: 'Late Coming Permission',
        date: new Date().toISOString().split('T')[0],
        fromTime: '09:40 AM',
        toTime: '10:40 AM',
        duration: '1.0 Hour',
        durationHours: 1.0,
        reason: 'Traffic congestion on bridge; covered late arrival punch',
        status: 'Approved',
        appliedOn: new Date().toISOString(),
        approverRemarks: 'Approved late check-in waiver',
        isLateWaiver: true,
    },
    {
        id: 'REQ-2026-002',
        type: 'Leave',
        employeeCode: '1001',
        employeeName: 'Sample Employee',
        department: 'Operations',
        reportPersonId: '1014',
        leaveType: 'Casual Leave (CL)',
        fromDate: new Date().toISOString().split('T')[0],
        toDate: new Date().toISOString().split('T')[0],
        duration: '1 Day',
        reason: 'Monthly allocated casual leave for personal work',
        status: 'Approved',
        appliedOn: new Date(Date.now() - 86400000 * 5).toISOString(),
        approverRemarks: 'Approved regular monthly CL',
    }
];

export const getAllStoredApplications = async (): Promise<ApplicationRecord[]> => {
    try {
        const json = await AsyncStorage.getItem(STORAGE_KEY_APPLICATIONS);
        if (json) {
            const list = JSON.parse(json);
            if (Array.isArray(list)) return list;
        }
    } catch (e) {
        console.log('Error reading applications:', e);
    }
    return DEFAULT_INITIAL_APPLICATIONS;
};

export const saveApplication = async (app: ApplicationRecord): Promise<ApplicationRecord[]> => {
    const all = await getAllStoredApplications();
    const updated = [app, ...all.filter(item => item.id !== app.id)];
    try {
        await AsyncStorage.setItem(STORAGE_KEY_APPLICATIONS, JSON.stringify(updated));
    } catch (e) {
        console.log('Error saving application:', e);
    }
    return updated;
};

export const updateApplicationStatus = async (
    appId: string,
    status: 'Approved' | 'Rejected',
    remarks?: string
): Promise<ApplicationRecord[]> => {
    const all = await getAllStoredApplications();
    const updated = all.map((item) => {
        if (item.id === appId) {
            return {
                ...item,
                status,
                approverRemarks: remarks || (status === 'Approved' ? 'Approved by supervisor' : 'Rejected by supervisor'),
            };
        }
        return item;
    });
    try {
        await AsyncStorage.setItem(STORAGE_KEY_APPLICATIONS, JSON.stringify(updated));
    } catch (e) {
        console.log('Error updating application status:', e);
    }
    return updated;
};

export const calculateMonthlyPermissionPolicy = (
    applications: ApplicationRecord[],
    employeeCode: string,
    monthPrefix?: string // format: 'YYYY-MM'
): PermissionPolicy => {
    const targetMonth = monthPrefix || new Date().toISOString().substring(0, 7);
    
    // Filter this employee's permissions in target month that are not rejected
    const empPermsThisMonth = applications.filter((app) => {
        if (app.type !== 'Permission') return false;
        const matchesEmp = !employeeCode || app.employeeCode === employeeCode;
        if (!matchesEmp) return false;
        if (app.status === 'Rejected') return false;
        const appDate = app.date || app.appliedOn?.substring(0, 10) || '';
        return appDate.startsWith(targetMonth);
    });

    let used = 0;
    for (const p of empPermsThisMonth) {
        if (typeof p.durationHours === 'number' && !isNaN(p.durationHours)) {
            used += p.durationHours;
        } else {
            const match = p.duration.match(/([\d.]+)/);
            if (match) {
                used += parseFloat(match[1]) || 1.0;
            } else {
                used += 1.0;
            }
        }
    }

    used = Math.round(used * 10) / 10;
    const remaining = Math.max(0, Math.round((DEFAULT_PERMISSION_MAX_HOURS - used) * 10) / 10);

    return {
        maxMonthlyHours: DEFAULT_PERMISSION_MAX_HOURS,
        usedHoursThisMonth: used,
        remainingHours: remaining,
    };
};

export const getPermissionStatusForDate = (
    applications: ApplicationRecord[],
    employeeCode: string,
    dateStr: string
): { hasPermission: boolean; status: 'Approved' | 'Pending' | 'Rejected' | 'None'; record?: ApplicationRecord; isLateWaiver: boolean } => {
    const matches = applications.filter((app) => {
        const matchesEmp = !employeeCode || app.employeeCode === String(employeeCode);
        const matchesDate = app.date === dateStr || (app.fromDate && app.toDate && dateStr >= app.fromDate && dateStr <= app.toDate);
        return matchesEmp && matchesDate;
    });

    if (matches.length === 0) {
        return { hasPermission: false, status: 'None', isLateWaiver: false };
    }

    // Prefer approved first, then pending, then rejected
    const approved = matches.find(m => m.status === 'Approved');
    if (approved) {
        const isLate = approved.type === 'Permission' && (approved.permissionType?.toLowerCase().includes('late') || !!approved.isLateWaiver);
        return { hasPermission: true, status: 'Approved', record: approved, isLateWaiver: isLate };
    }

    const pending = matches.find(m => m.status === 'Pending');
    if (pending) {
        const isLate = pending.type === 'Permission' && (pending.permissionType?.toLowerCase().includes('late') || !!pending.isLateWaiver);
        return { hasPermission: true, status: 'Pending', record: pending, isLateWaiver: isLate };
    }

    const rejected = matches[0];
    const isLate = rejected.type === 'Permission' && (rejected.permissionType?.toLowerCase().includes('late') || !!rejected.isLateWaiver);
    return { hasPermission: true, status: rejected.status, record: rejected, isLateWaiver: isLate };
};
