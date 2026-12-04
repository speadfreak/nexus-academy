// Admin Command OS — per-section error boundary.
//
// One broken workspace must never blank the whole cockpit: the boundary
// catches render-time failures in a single tab pane and offers a retry.
// Purely a frontend containment measure — no data, query or gating changes.

import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  children: ReactNode;
  /** Human section name for the fallback copy. */
  label: string;
}

interface State {
  error: Error | null;
  resetKey: number;
}

export class SectionErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Containment log only — the admin Terminal tab remains the real feed.
    console.error(`[admin] ${this.props.label} section crashed:`, error, info.componentStack);
  }

  componentDidUpdate(prevProps: Props) {
    // A new active section resets the boundary automatically.
    if (prevProps.label !== this.props.label && (this.state.error || this.state.resetKey !== 0)) {
      this.setState({ error: null, resetKey: 0 });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="cmdos-panel flex flex-col items-center gap-3 px-6 py-12 text-center">
          <div className="flex size-11 items-center justify-center rounded-xl bg-rose-400/10 text-rose-300">
            <AlertTriangle className="size-5" />
          </div>
          <p className="text-sm font-bold text-foreground">
            {this.props.label} — this section failed to render
          </p>
          <p className="max-w-sm text-[12px] leading-relaxed text-muted-foreground">
            The rest of the console is unaffected. Retry the section, or check
            the Terminal tab for the underlying error.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="cursor-pointer rounded-lg bg-white/[0.04] font-mono text-[10px]"
            onClick={() => this.setState((p) => ({ error: null, resetKey: p.resetKey + 1 }))}
          >
            <Loader2 className="size-3" /> Retry section
          </Button>
        </div>
      );
    }
    return <div key={this.state.resetKey}>{this.props.children}</div>;
  }
}
