import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Change quand l'onglet actif change : remet la frontière à zéro. */
  resetKey: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/** Isole les erreurs d'une section pour garder la coque et la navigation utilisables. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[TennoAtlas] Erreur dans une section :', error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        className="panel relative flex flex-col items-center overflow-hidden px-6 py-14 text-center sm:py-20"
        role="alert"
      >
        <div
          className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[28rem] -translate-x-1/2 rounded-full bg-coral-400/[0.09] blur-3xl"
          aria-hidden="true"
        />
        <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-coral-400/25 bg-coral-400/10 text-coral-400">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="label-caps relative mt-5">Section interrompue</p>
        <h2 className="relative mt-2 max-w-lg font-display text-2xl font-semibold tracking-tight text-slate-50">
          Cette section a rencontré une anomalie.
        </h2>
        <p className="relative mt-2 max-w-md text-sm leading-relaxed text-slate-400">
          Les autres parties de TennoAtlas restent accessibles depuis la navigation. Rechargez cette section pour
          reprendre, ou relancez l’application si le problème persiste.
        </p>
        <div className="relative mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Button variant="primary" onClick={this.handleRetry} icon={<RotateCcw className="h-4 w-4" />}>
            Recharger la section
          </Button>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Relancer l’application
          </Button>
        </div>
      </div>
    );
  }
}
