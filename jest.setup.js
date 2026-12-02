/* eslint-env jest */
jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('react-native-fs', () => ({
    DocumentDirectoryPath: '/mock/documents',
    DownloadDirectoryPath: '/mock/downloads',
    writeFile: jest.fn(),
    readFile: jest.fn(),
    exists: jest.fn(),
}));

jest.mock('react-native-file-viewer', () => ({
    open: jest.fn(),
}));

jest.mock('react-native-sqlite-storage', () => ({
    openDatabase: jest.fn(() => ({
        transaction: jest.fn(),
        executeSql: jest.fn(),
    })),
    enablePromise: jest.fn(),
}));