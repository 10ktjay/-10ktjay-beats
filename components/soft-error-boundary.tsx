"use client";

import { Component, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  fallback?: ReactNode;
  label?: string;
  /** When this changes after a crash, clear the error so children remount once — without remounting on every change while healthy. */
  resetKey?: string | number;
};

type State = {
  error: Error | null;
};

/** Isolates a subtree crash so the rest of the page (pills/tabs) keeps working. */
export class SoftErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`[soft-boundary${this.props.label ? `:${this.props.label}` : ""}]`, error);
  }

  componentDidUpdate(prevProps: Props) {
    if (
      this.state.error &&
      this.props.resetKey !== undefined &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div className="grid h-full min-h-[12rem] place-items-center px-4 text-center text-sm text-muted">
          This section couldn’t load. Try another filter or refresh — other controls still work.
        </div>
      );
    }
    return this.props.children;
  }
}
