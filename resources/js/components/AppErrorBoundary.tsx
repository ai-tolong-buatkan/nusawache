import { Component, type ErrorInfo, type ReactNode } from 'react';

import { ErrorView } from './ErrorView';

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    message: string | null;
}

export class AppErrorBoundary extends Component<Props, State> {
    state: State = {
        hasError: false,
        message: null,
    };

    static getDerivedStateFromError(error: Error): State {
        return {
            hasError: true,
            message: error?.message ? error.message.slice(0, 220) : null,
        };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('Nusawache UI boundary caught an error:', error, info.componentStack);
    }

    render() {
        if (this.state.hasError) {
            return (
                <ErrorView
                    kind="client_crash"
                    detailMessage={this.state.message}
                    onRetry={() => {
                        this.setState({ hasError: false, message: null });
                        window.location.reload();
                    }}
                />
            );
        }
        return this.props.children;
    }
}
