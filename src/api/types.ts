export interface Transaction {
    id: string;
    employeeId: string;
    employeeName: string;
    timestamp: string;
    direction: 'IN' | 'OUT';
    device: string;
    method: 'Face ID' | 'Fingerprint' | 'RFID Card';
}

export interface DailyAttendanceRecord {
    employeeId: string;
    employeeName: string;
    department: string;
    status: 'Present' | 'Absent' | 'Weekly-Off' | 'On-Leave';
    firstIn: string | null;
    lastOut: string | null;
    isLate: boolean;
    isEarlyExit: boolean;
    totalWorkMinutes: number;
    date: string;
    lateMinutes?: number;
    earlyExitMinutes?: number;
    rawPunches?: Transaction[];
    email?: string;
    phone?: string;
    designation?: string;
    gender?: string;
}

export interface Employee {
    id: string;
    name: string;
    designation: string;
    department: string;
    status: 'Active' | 'Inactive';
    email: string;
    phone: string;
    avatarColor: string;
    verificationMode?: 'Face' | 'Fingerprint' | 'RFID';
    gender?: string;
}

