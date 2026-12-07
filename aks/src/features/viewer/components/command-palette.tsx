"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Command } from "cmdk";
import { useState } from "react";
import { useI18n } from "../../../lib/akg/i18n/provider";
import { normalizeSearch } from "../../../lib/geogen/domain/visibility";
import { copy } from "../copy";
import { presets, workspaces } from "../v05-copy";
import { usePresentation } from "../state/presentation-store";
import { allowsWorkspace, useViewerStore, type Workspace } from "../state/viewer-store";
import {
  ClearSelectionIcon,
  CloseIcon,
  EyeIcon,
  EyeOffIcon,
  FitViewIcon,
  FolderOpenIcon,
  HandIcon,
  HelpIcon,
  HomeIcon,
  IsolateIcon,
  MaximizeIcon,
  MultiSelectIcon,
  OrbitIcon,
  ResetCameraIcon,
  SettingsIcon,
  SidebarLeftIcon,
  SidebarRightIcon,
  SunIcon,
} from "./icons";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasModel: boolean;
  isLost: boolean;
  isBusy: boolean;
  hasSelection: boolean;
  hasVisibilityOverrides: boolean;
  onOpenFile: () => void;
  onLoadSampleIfc: () => void;
  onFit: () => void;
  onReset: () => void;
  onSetOrbit: () => void;
  onSetPan: () => void;
  onHideSelected: () => void;
  onIsolateSelected: () => void;
  onShowAll: () => void;
  onClearSelection: () => void;
  onToggleMultiSelect: () => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onToggleFocus: () => void;
  onOpenHelp: () => void;
  onOpenSettings?: () => void;
  onToggleTheme: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  hasModel,
  isLost,
  isBusy,
  hasSelection,
  hasVisibilityOverrides,
  onOpenFile,
  onLoadSampleIfc,
  onFit,
  onReset,
  onSetOrbit,
  onSetPan,
  onHideSelected,
  onIsolateSelected,
  onShowAll,
  onClearSelection,
  onToggleMultiSelect,
  onToggleLeft,
  onToggleRight,
  onToggleFocus,
  onOpenHelp,
  onOpenSettings,
  onToggleTheme,
}: CommandPaletteProps) {
  const { messages } = useI18n();
  const [search, setSearch] = useState("");
  const cameraDisabled = !hasModel || isLost;
  const setWorkspace = useViewerStore((s) => s.setWorkspace);
  const workspaceGraph = useViewerStore((s) => s.sceneGraph);
  const capabilities = useViewerStore((s) => s.capabilities);
  const showNavCube = usePresentation((s) => s.showNavCube);
  const setShowNavCube = usePresentation((s) => s.setShowNavCube);

  function run(action: () => void) {
    onOpenChange(false);
    setSearch("");
    action();
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setSearch("");
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="gg-cmd-overlay" />
        <Dialog.Popup className="gg-cmd-popup" aria-label={copy.commandTitle}>
          <Dialog.Title className="visually-hidden">{copy.commandTitle}</Dialog.Title>
          <Command
            label={copy.commandTitle}
            className="gg-cmd"
            loop
            filter={(value, query) =>
              normalizeSearch(value).includes(normalizeSearch(query.trim())) ? 1 : 0
            }
          >
            <div className="gg-cmd__head">
              <span className="gg-section-index gg-technical-label">{copy.commandTitle}</span>
              <Dialog.Close className="gg-cmd__close" aria-label={copy.controlsClose}>
                <CloseIcon width={14} height={14} />
                <span>Esc</span>
              </Dialog.Close>
            </div>
            <Command.Input
              className="gg-cmd__input"
              value={search}
              onValueChange={setSearch}
              placeholder={copy.commandPlaceholder}
            />
            <Command.List className="gg-cmd__list">
              <Command.Empty className="gg-cmd__empty">{copy.commandEmpty}</Command.Empty>

              <Command.Group heading="IFC" className="gg-cmd__group">
                <Command.Item
                  className="gg-cmd__item"
                  disabled={isBusy}
                  onSelect={() => run(onOpenFile)}
                >
                  <FolderOpenIcon width={14} height={14} />
                  <span>Open IFC Model (.ifc)</span>
                </Command.Item>
                <Command.Item
                  className="gg-cmd__item"
                  disabled={isBusy}
                  onSelect={() => run(onLoadSampleIfc)}
                >
                  <HomeIcon width={14} height={14} />
                  <span>IFC4 Structural Frame Sample</span>
                </Command.Item>
              </Command.Group>

              {hasModel && (
                <Command.Group heading={messages.navigation.workspaces.label} className="gg-cmd__group">
                  {(["explore", "structural", "analytical", "bim", "inspect"] as Workspace[]).map((id) =>
                    allowsWorkspace(workspaceGraph, id, capabilities) ? (
                      <Command.Item
                        key={id}
                        className="gg-cmd__item"
                        onSelect={() => run(() => setWorkspace(id))}
                      >
                        <span>{workspaces[id]}</span>
                      </Command.Item>
                    ) : null
                  )}
                </Command.Group>
              )}

              {!cameraDisabled && (
                <Command.Group heading={messages.navigation.camera.orbit} className="gg-cmd__group">
                  <Command.Item className="gg-cmd__item" onSelect={() => run(onSetOrbit)}>
                    <OrbitIcon width={14} height={14} />
                    <span>{copy.orbit}</span>
                  </Command.Item>
                  <Command.Item className="gg-cmd__item" onSelect={() => run(onSetPan)}>
                    <HandIcon width={14} height={14} />
                    <span>{copy.pan}</span>
                  </Command.Item>
                  <Command.Item className="gg-cmd__item" onSelect={() => run(onFit)}>
                    <FitViewIcon width={14} height={14} />
                    <span>{copy.fit}</span>
                    <kbd className="gg-kbd">F</kbd>
                  </Command.Item>
                  <Command.Item className="gg-cmd__item" onSelect={() => run(onReset)}>
                    <ResetCameraIcon width={14} height={14} />
                    <span>{copy.resetCamera}</span>
                    <kbd className="gg-kbd">R</kbd>
                  </Command.Item>
                  {Object.entries(presets).map(([id, label]) => (
                    <Command.Item
                      key={id}
                      className="gg-cmd__item"
                      onSelect={() =>
                        run(() => usePresentation.getState().access?.preset(id as keyof typeof presets))
                      }
                    >
                      <span>{label}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {hasModel && (
                <Command.Group heading={copy.panelStructure} className="gg-cmd__group">
                  <Command.Item className="gg-cmd__item" onSelect={() => run(onToggleMultiSelect)}>
                    <MultiSelectIcon width={14} height={14} />
                    <span>{copy.multiSelect}</span>
                  </Command.Item>
                  {hasSelection && (
                    <>
                      <Command.Item className="gg-cmd__item" onSelect={() => run(onHideSelected)}>
                        <EyeOffIcon width={14} height={14} />
                        <span>{copy.hideSelected}</span>
                        <kbd className="gg-kbd">H</kbd>
                      </Command.Item>
                      <Command.Item className="gg-cmd__item" onSelect={() => run(onIsolateSelected)}>
                        <IsolateIcon width={14} height={14} />
                        <span>{copy.isolateSelected}</span>
                        <kbd className="gg-kbd">I</kbd>
                      </Command.Item>
                      <Command.Item className="gg-cmd__item" onSelect={() => run(onClearSelection)}>
                        <ClearSelectionIcon width={14} height={14} />
                        <span>{copy.clearSelection}</span>
                      </Command.Item>
                    </>
                  )}
                  {hasVisibilityOverrides && (
                    <Command.Item className="gg-cmd__item" onSelect={() => run(onShowAll)}>
                      <EyeIcon width={14} height={14} />
                      <span>{copy.showAll}</span>
                      <kbd className="gg-kbd">A</kbd>
                    </Command.Item>
                  )}
                </Command.Group>
              )}

              <Command.Group heading={messages.common.settings.openButton} className="gg-cmd__group">
                {hasModel && (
                  <>
                    <Command.Item className="gg-cmd__item" onSelect={() => run(onToggleLeft)}>
                      <SidebarLeftIcon width={14} height={14} />
                      <span>{copy.panelToggleLeft}</span>
                      <kbd className="gg-kbd">[</kbd>
                    </Command.Item>
                    <Command.Item className="gg-cmd__item" onSelect={() => run(onToggleRight)}>
                      <SidebarRightIcon width={14} height={14} />
                      <span>{copy.panelToggleRight}</span>
                      <kbd className="gg-kbd">]</kbd>
                    </Command.Item>
                    <Command.Item className="gg-cmd__item" onSelect={() => run(onToggleFocus)}>
                      <MaximizeIcon width={14} height={14} />
                      <span>{messages.navigation.camera.focusModeEnter}</span>
                    </Command.Item>
                    <Command.Item
                      className="gg-cmd__item"
                      onSelect={() => run(() => setShowNavCube(!showNavCube))}
                    >
                      <span>{showNavCube ? "Ocultar cubo de orientação" : "Mostrar cubo de orientação"}</span>
                    </Command.Item>
                  </>
                )}
                <Command.Item className="gg-cmd__item" onSelect={() => run(onToggleTheme)}>
                  <SunIcon width={14} height={14} />
                  <span>{messages.common.settings.tabs.appearance}</span>
                </Command.Item>
                {onOpenSettings && (
                  <Command.Item className="gg-cmd__item" onSelect={() => run(onOpenSettings)}>
                    <SettingsIcon width={14} height={14} />
                    <span>{messages.common.settings.openButton}</span>
                  </Command.Item>
                )}
                <Command.Item className="gg-cmd__item" onSelect={() => run(onOpenHelp)}>
                  <HelpIcon width={14} height={14} />
                  <span>{copy.controlsTitle}</span>
                  <kbd className="gg-kbd">?</kbd>
                </Command.Item>
              </Command.Group>
            </Command.List>
          </Command>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
