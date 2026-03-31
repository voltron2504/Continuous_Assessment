import React, { useState, useEffect, useMemo } from 'react';
import { UniversitySettings } from '../../../shared/types/types';
import { useAppContext } from '../../../shared/context/AppContext';
import { DevAdminSettings } from '../../../shared/components/DevUI';
import { INITIAL_SETTINGS } from '../../../shared/constants/constants';
import { toastError, toastInfo, toastSuccess } from '../../../shared/utils/toast';
import { uploadPolicies, validateSingleFile } from '../../../shared/utils/fileValidator';
import { usesDefaultPlaceholderSettings } from '../../../shared/utils/settingsGuards';

interface SettingsTabProps {
  isDarkMode: boolean;
}

const SettingsTab: React.FC<SettingsTabProps> = ({ isDarkMode }) => {
  const { settings, isSettingsHydrated, updateSettings } = useAppContext();
  const [localSettings, setLocalSettings] = useState<UniversitySettings>(settings);
  const [newAdminPin, setNewAdminPin] = useState('');

  const isUsingDefaultPlaceholderValues = useMemo(() => {
    return usesDefaultPlaceholderSettings(localSettings, INITIAL_SETTINGS);
  }, [localSettings]);

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const result = validateSingleFile(file, uploadPolicies.brandingImage, 'Logo image');
      if (!result.ok) {
        toastError(result.error || 'Invalid logo image.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () =>
        setLocalSettings((s) => ({ ...s, logoUrl: reader.result as string }));
      reader.readAsDataURL(file);
    }
  };

  const handleHeaderImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const result = validateSingleFile(file, uploadPolicies.brandingImage, 'Header image');
      if (!result.ok) {
        toastError(result.error || 'Invalid header image.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () =>
        setLocalSettings((s) => ({ ...s, headerImageUrl: reader.result as string }));
      reader.readAsDataURL(file);
    }
  };

  const handleSave = async () => {
    if (!isSettingsHydrated) {
      toastInfo('Settings are still syncing from server. Please wait a moment and try again.');
      return;
    }

    if (isUsingDefaultPlaceholderValues) {
      const shouldContinue = window.confirm(
        'These values still match the default placeholder settings. Continue saving anyway?',
      );
      if (!shouldContinue) return;
    }

    try {
      const settingsToSave = newAdminPin
        ? { ...localSettings, adminPassword: newAdminPin }
        : localSettings;
      await updateSettings(settingsToSave);
      if (newAdminPin) {
        if (newAdminPin.length < 4) {
          toastError('PIN must be at least 4 characters.');
          return;
        }
        setNewAdminPin('');
        toastSuccess('Settings and admin PIN updated successfully.');
      } else {
        toastSuccess('Settings saved successfully.');
      }
    } catch (error: any) {
      toastError(error?.message || 'Failed to save settings. Please try again.');
    }
  };

  return (
    <div
      className={`p-4 lg:p-10 rounded-2xl lg:rounded-glass-xl space-y-8 lg:space-y-12 border ${isDarkMode ? 'bg-white/[0.08] border-white/[0.12]' : 'bg-white border-slate-200 shadow-md'}`}
    >
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h3 className={`text-2xl font-bold mb-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
            Global Configuration
          </h3>
          <p className={`${isDarkMode ? 'text-slate-400' : 'text-slate-500'} text-sm`}>
            Manage your institutional branding and administrative security.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <span
              className={`inline-flex items-center px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wide border ${
                !isSettingsHydrated
                  ? isDarkMode
                    ? 'bg-amber-500/10 text-amber-300 border-amber-400/30'
                    : 'bg-amber-100 text-amber-700 border-amber-200'
                  : isUsingDefaultPlaceholderValues
                    ? isDarkMode
                      ? 'bg-red-500/10 text-red-300 border-red-400/30'
                      : 'bg-red-100 text-red-700 border-red-200'
                    : isDarkMode
                      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-400/30'
                      : 'bg-emerald-100 text-emerald-700 border-emerald-200'
              }`}
            >
              {!isSettingsHydrated
                ? 'Syncing'
                : isUsingDefaultPlaceholderValues
                  ? 'Placeholder Values'
                  : 'Synced'}
            </span>
          </div>
        </div>
        <button
          onClick={handleSave}
          disabled={!isSettingsHydrated}
          className={`bg-glass-teal text-slate-950 font-bold px-8 py-3 rounded-xl uppercase tracking-[0.2em] text-xs shadow-xl shadow-glass-teal/20 transition-all w-full md:w-auto ${isSettingsHydrated ? 'hover:scale-105' : 'opacity-60 cursor-not-allowed'}`}
        >
          Save Changes
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
        {/* University Logo */}
        <div className="space-y-4">
          <label
            className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}
          >
            University Logo
          </label>
          <div className="flex gap-4 items-center p-6 rounded-2xl border bg-slate-500/5 border-white/5">
            <img
              src={localSettings.logoUrl}
              className={`rounded-xl p-2 border object-contain bg-transparent ${isDarkMode ? 'border-white/20' : 'border-slate-200'}`}
              style={{
                width: `${(localSettings.logoScale || 1) * 80}px`,
                height: `${(localSettings.logoScale || 1) * 80}px`,
              }}
              alt="logo"
            />
            <div className="flex-1 space-y-4">
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className={`w-full text-xs font-semibold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
              />
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                    Logo Scale
                  </span>
                  <span
                    className={`text-xs font-bold ${isDarkMode ? 'text-white' : 'text-slate-700'}`}
                  >
                    {((localSettings.logoScale || 1) * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="2"
                  step="0.1"
                  value={localSettings.logoScale || 1}
                  onChange={(e) =>
                    setLocalSettings((s) => ({ ...s, logoScale: parseFloat(e.target.value) }))
                  }
                  className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-glass-teal"
                />
              </div>
              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                Recommended: Transparent PNG/SVG
              </p>
            </div>
          </div>
        </div>

        {/* Header Image */}
        <div className="space-y-4">
          <label
            className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}
          >
            University Header Image
          </label>
          <div className="flex gap-4 items-center p-6 rounded-2xl border bg-slate-500/5 border-white/5">
            {localSettings.headerImageUrl ? (
              <img
                src={localSettings.headerImageUrl}
                className={`rounded-xl p-2 border object-contain bg-white ${isDarkMode ? 'border-white/20' : 'border-slate-200'}`}
                style={{
                  width: `${(localSettings.headerImageScale || 1) * 200}px`,
                  height: 'auto',
                  maxHeight: '100px',
                }}
                alt="header"
              />
            ) : (
              <div
                className={`size-20 rounded-xl border-2 border-dashed flex items-center justify-center ${isDarkMode ? 'border-slate-700 text-slate-700' : 'border-slate-300 text-slate-300'}`}
              >
                <span className="material-symbols-outlined">image</span>
              </div>
            )}
            <div className="flex-1 space-y-4">
              <input
                type="file"
                accept="image/*"
                onChange={handleHeaderImageUpload}
                className={`w-full text-xs font-semibold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
              />
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                    Image Scale
                  </span>
                  <span
                    className={`text-xs font-bold ${isDarkMode ? 'text-white' : 'text-slate-700'}`}
                  >
                    {((localSettings.headerImageScale || 1) * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="2"
                  step="0.1"
                  value={localSettings.headerImageScale || 1}
                  onChange={(e) =>
                    setLocalSettings((s) => ({
                      ...s,
                      headerImageScale: parseFloat(e.target.value),
                    }))
                  }
                  className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-glass-teal"
                />
              </div>
              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                Used in Document Headers (Wide Format)
              </p>
            </div>
          </div>
        </div>

        {/* Admin PIN */}
        <div className="space-y-4">
          <label
            className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}
          >
            Admin Security PIN
          </label>
          <div className="p-6 rounded-2xl border bg-glass-rose/5 border-glass-rose/10">
            <input
              type="password"
              placeholder="Set New Administrative PIN"
              className={`w-full border-b bg-transparent py-2 outline-none font-bold placeholder:text-slate-500 ${isDarkMode ? 'border-white/10 text-white' : 'border-slate-200 text-slate-900'}`}
              value={newAdminPin}
              onChange={(e) => setNewAdminPin(e.target.value)}
            />
          </div>
        </div>

        {/* University Name */}
        <div className="space-y-4">
          <label
            className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}
          >
            University Name
          </label>
          <input
            className={`w-full border rounded-xl px-4 py-3 font-bold ${isDarkMode ? 'bg-slate-950/80 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
            value={localSettings.name}
            onChange={(e) => setLocalSettings((s) => ({ ...s, name: e.target.value }))}
          />
        </div>

        {/* School */}
        <div className="space-y-4">
          <label
            className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}
          >
            School / Department Name
          </label>
          <input
            className={`w-full border rounded-xl px-4 py-3 font-bold ${isDarkMode ? 'bg-slate-950/80 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
            placeholder="e.g. School of Engineering & Technology"
            value={localSettings.school || ''}
            onChange={(e) => setLocalSettings((s) => ({ ...s, school: e.target.value }))}
          />
        </div>

        {/* Academic Session */}
        <div className="space-y-4">
          <label
            className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}
          >
            Current Academic Session
          </label>
          <select
            className={`w-full border rounded-xl px-4 py-3 font-bold focus:outline-none focus:ring-2 focus:ring-glass-teal/60 ${isDarkMode ? 'bg-slate-900 border-white/20 text-white placeholder-white/70' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
            value={localSettings.academicSession || ''}
            onChange={(e) => setLocalSettings((s) => ({ ...s, academicSession: e.target.value }))}
          >
            <option value="">Select Session</option>
            {Array.from({ length: 6 }).map((_, i) => {
              const startYear = 2024 + i;
              const endYear = (startYear + 1).toString().slice(-2);
              const label = `${startYear}-${endYear}`;
              return (
                <option
                  key={label}
                  value={label}
                  className={
                    isDarkMode ? 'bg-slate-900 text-white' : 'text-slate-50 text-slate-900'
                  }
                >
                  {label}
                </option>
              );
            })}
          </select>
        </div>

        {/* Support Email */}
        <div className="space-y-4">
          <label
            className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}
          >
            Support Contact
          </label>
          <input
            className={`w-full border rounded-xl px-4 py-3 ${isDarkMode ? 'bg-slate-950/80 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
            value={localSettings.supportEmail || ''}
            onChange={(e) => setLocalSettings((s) => ({ ...s, supportEmail: e.target.value }))}
          />
        </div>

        <DevAdminSettings
          isDarkMode={isDarkMode}
          devModeEnabled={!!localSettings.devModeEnabled}
          onToggle={(val) => setLocalSettings((s) => ({ ...s, devModeEnabled: val }))}
        />

        {/* Google Drive Setup */}
        <div
          className={`mt-12 p-8 rounded-[2rem] border ${isDarkMode ? 'bg-white/[0.03] border-white/5' : 'bg-white border-slate-200 shadow-xl shadow-slate-200/40'}`}
        >
          <div className="flex items-center gap-4 mb-8">
            <div className="size-12 rounded-2xl bg-blue-500/20 flex items-center justify-center">
              <span className="material-symbols-outlined text-blue-500">cloud_done</span>
            </div>
            <div>
              <h3
                className={`text-lg font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
              >
                Google Drive Hybrid Storage
              </h3>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                Offload Bulk Data to Free Drive Storage (15GB+)
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-6">
            <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-500/20">
              <h4 className="text-sm font-bold text-amber-600 mb-2">
                🚀 Billing-Free Sync Configuration
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
                Follow the instruction guide to deploy a <strong>Google Apps Script</strong>. Once
                deployed as a Web App (Access: Anyone), paste the URL below.
              </p>
            </div>
            <div className="space-y-4">
              <label
                className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}
              >
                Apps Script Web App URL
              </label>
              <div className="flex gap-4">
                <input
                  className={`flex-1 border rounded-xl px-4 py-3 text-xs ${isDarkMode ? 'bg-slate-950/50 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                  placeholder="https://script.google.com/macros/s/..."
                  value={localSettings.googleAppsScriptUrl || ''}
                  onChange={(e) =>
                    setLocalSettings((s) => ({ ...s, googleAppsScriptUrl: e.target.value }))
                  }
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!isSettingsHydrated) {
                      toastInfo(
                        'Settings are still syncing from server. Please wait a moment and try again.',
                      );
                      return;
                    }
                    if (
                      localSettings.googleAppsScriptUrl?.startsWith('https://script.google.com')
                    ) {
                      try {
                        await updateSettings(localSettings);
                        toastSuccess(
                          'Success! Google Apps Script URL Saved. Document sync is now active.',
                        );
                      } catch (error: any) {
                        toastError(error?.message || 'Unable to save Google Apps Script URL.');
                      }
                    } else {
                      toastError('Please enter a valid Google Apps Script URL.');
                    }
                  }}
                  className="px-6 py-3 rounded-xl bg-blue-500 text-white text-[10px] font-semibold uppercase tracking-wide hover:scale-105 transition-all shadow-lg shadow-blue-500/20 whitespace-nowrap"
                >
                  Enable Sync
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsTab;
