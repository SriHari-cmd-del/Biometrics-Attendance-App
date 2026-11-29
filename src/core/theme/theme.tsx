import React, { createContext, useContext, useState } from 'react';


export interface AppThemeColors {
    primary: string;
    accent: string;
    background: string;
    card: string;
    text: string;
    subText: string;
    border: string;
    inputBackground: string;
    error: string;
    success: string;
    warning: string;
    info: string;
}

export interface AppTheme {
    dark: boolean;
    colors: AppThemeColors;
}

export const lightTheme: AppTheme = {
    dark: false,
    colors: {
        primary: '#1E40AF', // Royal Blue
        accent: '#D97706', // Refined Gold
        background: '#F1F5F9', // Light Slate Grey
        card: '#FFFFFF', // Pure White
        text: '#0F172A', // Slate 900
        subText: '#64748B', // Slate 500
        border: '#E2E8F0', // Slate 200
        inputBackground: '#F8FAFC', // Slate 50
        error: '#c02727', // Red
        success: '#10B981', // Emerald
        warning: '#F59E0B', // Amber
        info: '#06B6D4', // Cyan
    },
};

export const darkTheme: AppTheme = {
    dark: true,
    colors: {
        primary: '#3B6FE0', // Royal Blue (brightened for dark bg)
        accent: '#E0B33E', // Luminous Gold
        background: '#090D1A', // Midnight Space Navy
        card: '#111827', // Dark Slate 900
        text: '#F9FAFB', // Cool Light Grey
        subText: '#9CA3AF', // Cool Muted Grey
        border: '#1F2937', // Slate 800
        inputBackground: '#1F2937', // Muted Input Space
        error: '#F87171', // Coral Red
        success: '#34D399', // Mint Green
        warning: '#FBBF24', // Yellow Gold
        info: '#22D3EE', // Electric Cyan
    },
};

interface ThemeContextType {
    theme: AppTheme;
    isDark: boolean;
    setScheme: (scheme: 'light' | 'dark') => void;
    toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [isDark, setIsDark] = useState(false);

    const setScheme = (scheme: 'light' | 'dark') => {
        setIsDark(scheme === 'dark');
    };

    const toggleTheme = () => {
        setIsDark(prev => !prev);
    };

    const theme = isDark ? darkTheme : lightTheme;

    return (
        <ThemeContext.Provider value={{ theme, isDark, setScheme, toggleTheme }}>
            {children}
        </ThemeContext.Provider>
    );
};

export const useAppTheme = () => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useAppTheme must be used within a ThemeProvider');
    }
    return context;
};