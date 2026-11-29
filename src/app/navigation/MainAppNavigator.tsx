import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import DashboardScreen from '../../screens/DashboardScreen';
import EmployeeListScreen from '../../screens/EmployeeListScreen';
import LiveAttendanceScreen from '../../screens/LiveAttendanceScreen';
import TodayAttendanceScreen from '../../screens/TodayAttendanceScreen';
import MonthlyAttendanceScreen from '../../screens/MonthlyAttendanceScreen';
import LateComingReportScreen from '../../screens/LateComingReportScreen';
import EarlyExitReportScreen from '../../screens/EarlyExitReportScreen';
import { AbsentReportScreen } from '../../screens/AbsentReportScreen';
import MachineStatusScreen from '../../screens/MachineStatusScreen';
import { DownloadReportsScreen } from '../../screens/DownloadReportsScreen';
import { LunchBreakReportScreen } from '../../screens/LunchBreakReportScreen';
import { ApplyLeavePermissionScreen } from '../../screens/ApplyLeavePermissionScreen';

const Stack = createNativeStackNavigator();

const MainAppNavigator: React.FC = () => {
    return (
        <Stack.Navigator
            screenOptions={{
                headerShown: false,
            }}>
            <Stack.Screen name="DashboardScreen" component={DashboardScreen} />
            <Stack.Screen name="ApplyLeavePermission" component={ApplyLeavePermissionScreen} />
            <Stack.Screen name="EmployeeList" component={EmployeeListScreen} />
            <Stack.Screen name="LiveAttendance" component={LiveAttendanceScreen} />
            <Stack.Screen name="TodayAttendance" component={TodayAttendanceScreen} />
            <Stack.Screen name="MonthlyAttendance" component={MonthlyAttendanceScreen} />
            <Stack.Screen name="LateComingReport" component={LateComingReportScreen} />
            <Stack.Screen name="EarlyExitReport" component={EarlyExitReportScreen} />
            <Stack.Screen name="AbsentReport" component={AbsentReportScreen} />
            <Stack.Screen name="MachineStatus" component={MachineStatusScreen} />
            <Stack.Screen name="DownloadReports" component={DownloadReportsScreen} />
            <Stack.Screen name="LunchBreakReport" component={LunchBreakReportScreen} />
        </Stack.Navigator>
    );
};

export default MainAppNavigator;
