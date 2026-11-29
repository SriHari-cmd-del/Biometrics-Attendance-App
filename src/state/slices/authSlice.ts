import {
  createSlice,
  PayloadAction,
} from '@reduxjs/toolkit';

interface AuthState {

  token: string | null;

  refreshToken: string | null;

  user: any;

  isLoggedIn: boolean;
}

const initialState:
  AuthState = {

    token: null,

    refreshToken: null,

    user: null,

    isLoggedIn: false,
  };

const authSlice =
  createSlice({

    name: 'auth',

    initialState,

    reducers: {

      setCredentials: (
        state,
        action:
          PayloadAction<any>,
      ) => {

        state.token =
          action.payload.token;

        state.refreshToken =
          action.payload.refreshToken;

        state.user =
          action.payload.user;

        state.isLoggedIn =
          true;
      },

      logout: state => {

        state.token = null;

        state.refreshToken = null;

        state.user = null;

        state.isLoggedIn =
          false;
      },
    },
  });

export const {
  setCredentials,
  logout,
} = authSlice.actions;

export default
authSlice.reducer;