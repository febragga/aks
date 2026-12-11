"use client";

import { Menu } from "@base-ui/react/menu";
import {
  Box,
  Check,
  Cuboid,
  Download,
  FilePlus2,
  FolderInput,
  Globe,
  Waypoints,
} from "lucide-react";
import Link from "next/link";
import {
  LOCALE_META,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from "../../../lib/akg/i18n/config";
import { useI18n } from "../../../lib/akg/i18n/provider";
import { GEOGEN_VERSION_LABEL } from "../../../lib/geogen/version";
import { copy } from "../copy";
import { allowsWorkspace, useViewerStore, type Workspace } from "../state/viewer-store";
import { v05, workspaces } from "../v05-copy";
import { structuralCopy } from "../structural-copy";
import {
  BrandMarkIcon,
  CommandIcon,
  FolderOpenIcon,
  HelpIcon,
  MaximizeIcon,
  MoreIcon,
  SearchIcon,
  SettingsIcon,
  SidebarLeftIcon,
  SidebarRightIcon,
} from "./icons";
import { LanguageSwitcher } from "./language-switcher";
import { ThemeToggle } from "./theme-toggle";
import { ActionTooltip } from "./ui-tooltip";

interface ViewerTopbarProps {
  modelName?: string;
  formatLabel?: string;
  experimentalImport?: boolean;
  isBusy: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onOpenFile: () => void;
  onLoadSampleIfc: () => void;
  onOpenHelp: () => void;
  onOpenSettings?: () => void;
  onOpenCommand: () => void;
  onEnterFocusMode: () => void;
  hasIfc?: boolean;
  onNewProject?: () => void;
  onOpenProject?: () => void;
  onSaveProject?: () => void;
  onLoadPhysicalExample?: () => void;
  onLoadAnalyticalExample?: () => void;
}

const WORKSPACE_FAMILIES: {
  id: "physical" | "structural" | "analytical";
  items: Workspace[];
}[] = [
  { id: "physical", items: ["explore", "inspect"] },
  { id: "structural", items: ["structural", "bim"] },
  { id: "analytical", items: ["analytical"] },
];

const FAMILY_LABELS = {
  "pt-BR": {
    physical: "Modelo Físico",
    structural: "Engenharia Estrutural & IFC",
    analytical: "Dados Analíticos",
    openIfc: "Abrir IFC",
    sampleIfc: "Carregar pórtico IFC4 (exemplo)",
  },
  en: {
    physical: "Physical Model",
    structural: "Structural & IFC Knowledge",
    analytical: "Analytical Data",
    openIfc: "Open IFC",
    sampleIfc: "Load IFC4 structural frame sample",
  },
  fr: {
    physical: "Modèle Physique",
    structural: "Structure & Connaissance IFC",
    analytical: "Données Analytiques",
    openIfc: "Ouvrir IFC",
    sampleIfc: "Charger portique IFC4 (exemple)",
  },
} as const;

export function ViewerTopbar({
  modelName,
  formatLabel,
  experimentalImport,
  isBusy,
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
  onOpenFile,
  onLoadSampleIfc,
  onOpenHelp,
  onOpenSettings,
  onOpenCommand,
  onEnterFocusMode,
  hasIfc,
  onNewProject,
  onOpenProject,
  onSaveProject,
  onLoadPhysicalExample,
  onLoadAnalyticalExample,
}: ViewerTopbarProps) {
  const { locale, setLocale, messages, t } = useI18n();
  const labels = FAMILY_LABELS[locale];
  const project = structuralCopy[locale];
  const workspace = useViewerStore((state) => state.workspace);
  const setWorkspace = useViewerStore((state) => state.setWorkspace);
  const sceneGraph = useViewerStore((state) => state.sceneGraph);
  const capabilities = useViewerStore((state) => state.capabilities);

  return (
    <header className="gg-topbar" data-model={Boolean(modelName)}>
      <div className="gg-topbar__identity">
        <Link href="/" className="gg-brand" aria-label={`AKS — ${copy.backHome}`}>
          <BrandMarkIcon className="gg-brand__mark" aria-hidden="true" />
          <span className="gg-brand__name">AKS</span>
        </Link>
        <span className="gg-topbar__divider" aria-hidden="true" />
        <div className="gg-topbar__model">
          <h1 className="gg-topbar__title" title={modelName}>
            {modelName ?? copy.noModel}
          </h1>
          {formatLabel && (
            <span
              className="akg-format-tag gg-mono"
              title={t("navigation.topbar.activeFormat", { format: formatLabel })}
            >
              {formatLabel}
            </span>
          )}
          {experimentalImport && (
            <span
              className="gg-badge gg-badge--neutral gg-topbar__experimental"
              title="IFC4.3 experimental"
            >
              {messages.common.values.experimental}
            </span>
          )}
        </div>
      </div>

      {modelName && hasIfc && (
        <div className="akg-workspace-control">
          <label className="gg-workspace-picker">
            <span className="gg-workspace-picker__label" aria-hidden="true">
              {v05.workspace}
            </span>
            <select
              aria-label={v05.workspace}
              value={workspace}
              onChange={(event) => setWorkspace(event.currentTarget.value as Workspace)}
            >
              {WORKSPACE_FAMILIES.map((family) => {
                const allowed = family.items.filter((id) =>
                  allowsWorkspace(sceneGraph, id, capabilities)
                );
                return allowed.length ? (
                  <optgroup key={family.id} label={labels[family.id]}>
                    {allowed.map((id) => (
                      <option key={id} value={id}>
                        {workspaces[id]}
                      </option>
                    ))}
                  </optgroup>
                ) : null;
              })}
            </select>
          </label>
        </div>
      )}

      <div className="gg-topbar__actions">
        {modelName && (
          <div
            className="gg-topbar__panel-toggles"
            role="group"
            aria-label={messages.navigation.topbar.panelsAria}
          >
            <ActionTooltip label={copy.panelStructure} shortcut="[">
              <button
                type="button"
                className="gg-btn gg-btn--ghost gg-btn--icon"
                aria-pressed={leftOpen}
                aria-label={copy.panelToggleLeft}
                aria-keyshortcuts="["
                onClick={onToggleLeft}
              >
                <SidebarLeftIcon size={16} strokeWidth={1.75} />
              </button>
            </ActionTooltip>
            <ActionTooltip label={copy.panelProperties} shortcut="]">
              <button
                type="button"
                className="gg-btn gg-btn--ghost gg-btn--icon"
                aria-pressed={rightOpen}
                aria-label={copy.panelToggleRight}
                aria-keyshortcuts="]"
                onClick={onToggleRight}
              >
                <SidebarRightIcon size={16} strokeWidth={1.75} />
              </button>
            </ActionTooltip>
          </div>
        )}

        <ActionTooltip label={copy.commandTitle} shortcut="Ctrl+K">
          <button
            type="button"
            className="gg-btn gg-btn--secondary gg-cmd-trigger gg-hide-sm"
            aria-keyshortcuts="Control+k Meta+k"
            onClick={onOpenCommand}
          >
            <SearchIcon size={13} strokeWidth={1.75} aria-hidden="true" />
            <span>{copy.commandTitle}</span>
            <kbd className="gg-kbd">Ctrl K</kbd>
          </button>
        </ActionTooltip>

        <button
          type="button"
          className="gg-btn gg-btn--primary"
          disabled={isBusy}
          onClick={onOpenFile}
          aria-label={labels.openIfc}
        >
          <FolderOpenIcon size={15} strokeWidth={1.75} aria-hidden="true" />
          <span className="gg-hide-xs">{labels.openIfc}</span>
        </button>

        <Menu.Root>
          <Menu.Trigger
            type="button"
            className="gg-btn gg-btn--ghost gg-btn--icon gg-topbar-more"
            aria-label={messages.common.actions.moreActions}
            title={messages.common.actions.moreActions}
          >
            <MoreIcon size={16} strokeWidth={1.75} aria-hidden="true" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner
              side="bottom"
              align="end"
              sideOffset={6}
              collisionPadding={8}
              className="gg-menu-pos"
            >
              <Menu.Popup
                className="gg-popover-menu gg-topbar-menu"
                aria-label={messages.common.actions.moreActions}
              >
                <Menu.Group>
                  <Menu.GroupLabel className="gg-menu__label">{project.project}</Menu.GroupLabel>
                  {onNewProject && (
                    <Menu.Item className="gg-menu-item" onClick={onNewProject}>
                      <FilePlus2 size={14} strokeWidth={1.75} className="gg-menu__icon" aria-hidden="true" />
                      <span className="gg-menu-item__grow">{project.create}</span>
                    </Menu.Item>
                  )}
                  {onOpenProject && (
                    <Menu.Item className="gg-menu-item" disabled={isBusy} onClick={onOpenProject}>
                      <FolderInput size={14} strokeWidth={1.75} className="gg-menu__icon" aria-hidden="true" />
                      <span className="gg-menu-item__grow">{project.open}</span>
                    </Menu.Item>
                  )}
                  <Menu.Item
                    className="gg-menu-item"
                    disabled={!onSaveProject}
                    onClick={() => onSaveProject?.()}
                  >
                    <Download size={14} strokeWidth={1.75} className="gg-menu__icon" aria-hidden="true" />
                    <span className="gg-menu-item__grow">{project.save}</span>
                  </Menu.Item>
                </Menu.Group>

                <Menu.Separator className="gg-menu-sep" />

                <Menu.Group>
                  <Menu.GroupLabel className="gg-menu__label">IFC</Menu.GroupLabel>
                  <Menu.Item className="gg-menu-item" disabled={isBusy} onClick={onOpenFile}>
                    <FolderOpenIcon size={14} strokeWidth={1.75} className="gg-menu__icon" aria-hidden="true" />
                    <span className="gg-menu-item__grow">{labels.openIfc} (.ifc)</span>
                  </Menu.Item>
                  <Menu.Item className="gg-menu-item" disabled={isBusy} onClick={onLoadSampleIfc}>
                    <Box size={14} strokeWidth={1.75} className="gg-menu__icon" aria-hidden="true" />
                    <span className="gg-menu-item__grow">{labels.sampleIfc}</span>
                  </Menu.Item>
                  {onLoadAnalyticalExample && (
                    <Menu.Item className="gg-menu-item" disabled={isBusy} onClick={onLoadAnalyticalExample}>
                      <Waypoints size={14} strokeWidth={1.75} className="gg-menu__icon" aria-hidden="true" />
                      <span className="gg-menu-item__grow">{project.analyticalExample}</span>
                    </Menu.Item>
                  )}
                  {onLoadPhysicalExample && (
                    <Menu.Item className="gg-menu-item" disabled={isBusy} onClick={onLoadPhysicalExample}>
                      <Cuboid size={14} strokeWidth={1.75} className="gg-menu__icon" aria-hidden="true" />
                      <span className="gg-menu-item__grow">{project.physicalExample}</span>
                    </Menu.Item>
                  )}
                </Menu.Group>

                <Menu.Separator className="gg-menu-sep" />

                <Menu.Group>
                  <Menu.GroupLabel className="gg-menu__label">
                    {messages.common.settings.openButton}
                  </Menu.GroupLabel>
                  <Menu.Item className="gg-menu-item" onClick={onOpenCommand}>
                    <CommandIcon size={14} strokeWidth={1.75} className="gg-menu__icon" aria-hidden="true" />
                    <span className="gg-menu-item__grow">{copy.commandTitle}</span>
                    <kbd className="gg-kbd gg-menu__kbd" aria-hidden="true">Ctrl K</kbd>
                  </Menu.Item>
                  {modelName && (
                    <Menu.Item className="gg-menu-item" onClick={onEnterFocusMode}>
                      <MaximizeIcon size={14} strokeWidth={1.75} className="gg-menu__icon" aria-hidden="true" />
                      <span className="gg-menu-item__grow">{messages.navigation.camera.focusModeEnter}</span>
                    </Menu.Item>
                  )}
                  <Menu.Item className="gg-menu-item" onClick={onOpenHelp}>
                    <HelpIcon size={14} strokeWidth={1.75} className="gg-menu__icon" aria-hidden="true" />
                    <span className="gg-menu-item__grow">{copy.controlsTitle}</span>
                    <kbd className="gg-kbd gg-menu__kbd" aria-hidden="true">?</kbd>
                  </Menu.Item>
                  {onOpenSettings && (
                    <Menu.Item className="gg-menu-item" onClick={onOpenSettings}>
                      <SettingsIcon size={14} strokeWidth={1.75} className="gg-menu__icon" aria-hidden="true" />
                      <span className="gg-menu-item__grow">{messages.common.settings.openButton}</span>
                      <kbd className="gg-kbd gg-menu__kbd" aria-hidden="true">,</kbd>
                    </Menu.Item>
                  )}
                </Menu.Group>

                <Menu.Separator className="gg-menu-sep" />

                <Menu.Group>
                  <Menu.GroupLabel className="gg-menu__label">
                    <Globe size={11} strokeWidth={1.75} aria-hidden="true" />
                    <span>{messages.common.language.label}</span>
                  </Menu.GroupLabel>
                  <Menu.RadioGroup
                    value={locale}
                    onValueChange={(value) => setLocale(value as SupportedLocale)}
                  >
                    {SUPPORTED_LOCALES.map((code: SupportedLocale) => {
                      const meta = LOCALE_META[code];
                      return (
                        <Menu.RadioItem
                          key={code}
                          value={code}
                          closeOnClick
                          className="gg-menu-item"
                          data-active={code === locale ? "true" : undefined}
                          lang={meta.bcp47}
                        >
                          <span className="gg-mono gg-menu__lang-code" aria-hidden="true">
                            {meta.code}
                          </span>
                          <span className="gg-menu-item__grow">{meta.nativeName}</span>
                          {code === locale && (
                            <Check size={13} strokeWidth={2.2} className="gg-menu__check" aria-hidden="true" />
                          )}
                        </Menu.RadioItem>
                      );
                    })}
                  </Menu.RadioGroup>
                </Menu.Group>

                <Menu.Separator className="gg-menu-sep" />
                <div className="gg-menu__meta gg-mono">
                  AKS {GEOGEN_VERSION_LABEL} · IFC Structural Workspace
                </div>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>

        <div className="gg-hide-sm">
          <LanguageSwitcher />
        </div>
        <div className="gg-hide-sm">
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
