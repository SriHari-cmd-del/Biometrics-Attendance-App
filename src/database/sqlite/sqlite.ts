import SQLite from 'react-native-sqlite-storage';

SQLite.enablePromise(false);

const db = SQLite.openDatabase(
    {
        name: 'Spay',
        location: 'default',

    },
    () => {
        console.log('SQlite Connected');

    },

    (error: any) => {
        console.log('SQlite error:', error);
    },

)

export default db;