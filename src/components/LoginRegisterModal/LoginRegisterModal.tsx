import { useState } from 'react';
import { LoginInput, SigninResult } from "../../gql/graphql";
import {login, refreshTokenSimple, register} from "../../services/queries";
import { TokenRefresher } from "../../services/token_refresher";
import { useMutation } from "@tanstack/react-query";
import {useLoggedInStore, useLoginModalStore} from "../../services/globalstore";
import FoxgirlLoader from "../Loader/FoxgirlLoader";
import {mutationRegister} from "../../services/api/graphql/queries";

export interface LoginRegisterModalProps {
  closeFn?: () => void;
}

export default function LoginRegisterModal({ closeFn }: LoginRegisterModalProps) {
  // @ts-ignore
  const registerState = useLoginModalStore((state) => state.register);
  // @ts-ignore
  const [isRegisterState, setIsRegisterState] = useState(registerState);
  const [formData, setFormData] = useState({
    username: "",
    password: "",
    confirmPassword: "", // for registration validation
  });

  // @ts-ignore
  const setLoggedIn = useLoggedInStore((state) => state.setLoggedIn);


  const { mutate: mutateLogin, isLoading, isError, data, error } = useMutation<SigninResult>({
    ...login(),
    // @ts-ignore
    onSuccess: (response: SigninResult, _variables: LoginInput) => {
      localStorage.setItem("authToken", response.Credentials.token ?? '');
      localStorage.setItem("refreshToken", response.Credentials.refresh_token ?? '');
      setLoggedIn(true);
      // @ts-ignore
      TokenRefresher.getInstance(refreshTokenSimple).start(response.Credentials.token ?? '');
      if (closeFn) {
        closeFn();
      }
    },
    onError: () => {
      console.log("Login failed. Please check your credentials.");
    },
  });

  const { mutate: mutateRegister } = useMutation({
    ...register(),
    onSuccess: (response) => {
      console.log("Registration successful", response);
      // @ts-ignore
      mutateLogin({
        input: {
          username: formData.username,
          password: formData.password,
        },
      });
    },
    onError: () => {
      console.log("Registration failed");
    },
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };


  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isRegisterState) {
      const data: LoginInput = {username: formData.username, password: formData.password};
      // @ts-ignore
      mutateLogin({input: data});
    } else {
      if (formData.password !== formData.confirmPassword) {
        console.log("Passwords do not match");
        return;
      }
      // Handle registration logic here
      console.log("Registering user:", formData);
      const data: LoginInput = {username: formData.username, password: formData.password};
      // @ts-ignore
      mutateRegister({input: data});
    }
  };

  const title = !isRegisterState ? 'Login' : 'Register'

  return (
    <div className="weeb-auth-modal">
      <div className="auth-header">
        <div className="auth-logo-mark" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 22 22" fill="none">
            <path d="M4 5L8.5 16L11 10L13.5 16L18 5" stroke="white" strokeWidth="2.2" strokeLinecap="round"
                  strokeLinejoin="round"/>
            <circle cx="11" cy="11" r="1.2" fill="white" opacity="0.7"/>
          </svg>
        </div>
        <h2 className="auth-title">{title}</h2>
        <p className="auth-subtitle">weeb.vip admin</p>
      </div>

      <form onSubmit={handleSubmit} className="auth-form">
        <div className="weeb-form-field">
          <label className="weeb-form-label" htmlFor="auth-username">Email</label>
          <input
            id="auth-username"
            name="username"
            type="text"
            value={formData.username}
            onChange={handleChange}
            placeholder={!isRegisterState ? 'Enter your username or email' : 'Enter your weeb username'}
            className="weeb-form-input"
          />
        </div>

        <div className="weeb-form-field">
          <label className="weeb-form-label" htmlFor="auth-password">Password</label>
          <input
            id="auth-password"
            name="password"
            type="password"
            value={formData.password}
            onChange={handleChange}
            placeholder="Enter your password"
            className="weeb-form-input"
          />
        </div>

        {isRegisterState && (
          <div className="weeb-form-field">
            <label className="weeb-form-label" htmlFor="auth-confirm">Password</label>
            <input
              id="auth-confirm"
              name="confirmPassword"
              type="password"
              value={formData.confirmPassword}
              onChange={handleChange}
              placeholder="Enter your password again"
              className="weeb-form-input"
            />
          </div>
        )}

        {isLoading && (
          <FoxgirlLoader/>)
        }
        <button
          type="submit"
          disabled={isLoading}
          className="btn btn-accent btn--full auth-submit"
        >
          {title}
        </button>
      </form>

      <div className="auth-toggle">
        {!isRegisterState ? "Don't have an account?" : "Already have an account?"}{' '}
        <button
          type="button"
          onClick={() => setIsRegisterState(!isRegisterState)}
          className="link"
        >
          {!isRegisterState ? 'Register' : 'Login'}
        </button>
      </div>
    </div>
  );
}
