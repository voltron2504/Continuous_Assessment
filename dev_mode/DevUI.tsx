
import React from 'react';
import { Role, UniversitySettings } from '../types';

interface DevGatewayUIProps {
    settings: UniversitySettings;
    onLogin: (role: Role, data: any) => void;
}

export const DevGatewayUI: React.FC<DevGatewayUIProps> = ({ settings, onLogin }) => {
    if (!settings.devModeEnabled) return null;

    return (
        <div className="mt-8 pt-8 border-t border-slate-100/50 space-y-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-amber-500 text-center flex items-center justify-center gap-2">
                <span className="material-symbols-outlined text-sm">terminal</span>
                Developer Access Active
            </p>
            <div className="flex gap-2">
                {['admin', 'faculty', 'student'].map((r) => (
                    <button
                        key={r}
                        onClick={() => onLogin(r as any, { isDev: true })}
                        className="flex-1 py-3 px-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-700 text-[9px] font-black uppercase tracking-widest hover:bg-amber-100 transition-all text-center"
                    >
                        Dev {r}
                    </button>
                ))}
            </div>
        </div>
    );
};

interface DevAdminSettingsProps {
    isDarkMode: boolean;
    devModeEnabled: boolean;
    onToggle: (val: boolean) => void;
}

export const DevAdminSettings: React.FC<DevAdminSettingsProps> = ({ isDarkMode, devModeEnabled, onToggle }) => {
    return (
        <div className="space-y-4">
            <label className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>System Modes</label>
            <div className={`p-6 rounded-2xl border flex items-center justify-between ${isDarkMode ? 'bg-white/[0.03] border-white/10' : 'bg-white border-slate-200'}`}>
                <div className="flex items-center gap-4">
                    <div className={`size-10 rounded-xl flex items-center justify-center ${devModeEnabled ? 'bg-amber-500/20 text-amber-500' : 'bg-slate-500/10 text-slate-400'}`}>
                        <span className="material-symbols-outlined">{devModeEnabled ? 'terminal' : 'shield'}</span>
                    </div>
                    <div>
                        <h4 className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Developer Bypass Mode</h4>
                        <p className="text-[10px] text-slate-500 font-bold uppercase">Skip login for testing purposes</p>
                    </div>
                </div>
                <button
                    onClick={() => onToggle(!devModeEnabled)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${devModeEnabled ? 'bg-amber-500' : 'bg-slate-700'}`}
                >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${devModeEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
            </div>
        </div>
    );
};
