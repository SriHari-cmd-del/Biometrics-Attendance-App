import React from 'react';
import { NavigationContainer, } from '@react-navigation/native';
import RootNavigator from './navigation/RootNavigator';
import { ThemeProvider, } from '../core/theme';
import { Provider, } from 'react-redux';
import { store, } from '../state/store';
const App: React.FC = () => {
    return (
        <Provider store={store}>
            <ThemeProvider>
                <NavigationContainer>
                    <RootNavigator />
                </NavigationContainer>
            </ThemeProvider>
        </Provider>
    );
};
export default App;