import type { ReactNode } from 'react';

interface SettingsSectionProps {
  readonly id: string;
  readonly title: string;
  /** One sentence under the title, when the section needs context */
  readonly description?: ReactNode;
  readonly children: ReactNode;
}

/** A titled block of the settings page: plain heading above one or more grouped lists. */
export function SettingsSection({ id, title, description, children }: Readonly<SettingsSectionProps>) {
  const titleId = `${id}-title`;
  return (
    <section className="flex flex-col gap-3" aria-labelledby={titleId}>
      <header className="flex flex-col gap-1 px-4">
        <h3
          className="m-0 font-heading text-base leading-[1.25] font-semibold text-balance text-fg"
          id={titleId}
        >
          {title}
        </h3>
        {description && (
          <p className="m-0 max-w-[60ch] text-sm leading-[1.45] text-pretty text-fg-tertiary">
            {description}
          </p>
        )}
      </header>
      {children}
    </section>
  );
}

export type ConnectionState = 'ok' | 'error' | 'missing';

const CONNECTION_LABELS: Record<ConnectionState, string> = {
  ok: 'Connecté',
  error: 'Injoignable',
  missing: 'À configurer',
};

/** Connection status, sober: one grey word, red only when the server does not answer. */
export function ConnectionStatus({ state }: Readonly<{ state: ConnectionState }>) {
  return (
    <span
      className="text-sm leading-[1.3] whitespace-nowrap text-fg-tertiary data-[state=error]:text-danger"
      data-state={state}
    >
      {CONNECTION_LABELS[state]}
    </span>
  );
}

interface SettingsGroupHeadProps {
  readonly id: string;
  readonly title: string;
  readonly trailing?: ReactNode;
}

/** Small title of a grouped list inside a section (one server), with an optional status. */
export function SettingsGroupHead({ id, title, trailing }: Readonly<SettingsGroupHeadProps>) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4">
      <h4 className="m-0 font-body text-sm leading-[1.3] font-medium text-fg-secondary" id={id}>
        {title}
      </h4>
      {trailing}
    </div>
  );
}
