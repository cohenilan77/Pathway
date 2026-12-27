import React from 'react';
import ErrorPanel from './ErrorPanel.jsx';

// Stops one broken screen from blanking the whole app.
export default class ErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  // Moving to another tab gives the next screen a fresh start.
  componentDidUpdate(previous) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  componentDidCatch(error) {
    console.error('[screen]', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <ErrorPanel
        title="Something went wrong on this screen. Your saved work is safe."
        action="Reload"
        onAction={() => window.location.reload()}
      />
    );
  }
}
