import React, { useState } from 'react';
import { useAppContext } from '../../../shared/context/AppContext';
import { toastError, toastSuccess } from '../../../shared/utils/toast';

interface StudentSettingsProps {
  isDarkMode: boolean;
}

const StudentSettings: React.FC<StudentSettingsProps> = ({ isDarkMode }) => {
  const { user, changePassword: onChangePassword } = useAppContext();
  const [newPassword, setNewPassword] = useState('');

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((word) => word.charAt(0).toUpperCase())
      .slice(0, 2)
      .join('');
  };

  const handleApplySettings = async () => {
    if (newPassword) {
      if (newPassword.length < 4) return toastError('Password must be 4+ characters.');
      onChangePassword(newPassword);
      setNewPassword('');
    }
    if (newPassword) {
      toastSuccess('Profile updated successfully.');
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-10 animate-in slide-in-from-bottom-6 duration-500">
      <div
        className={`p-8 md:p-12 rounded-[2.5rem] md:rounded-[3.5rem] border shadow-2xl space-y-10 md:space-y-12 ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}
      >
        <div className="space-y-8">
          <div className="flex items-center gap-6 mb-8">
            <div
              className={`size-24 rounded-2xl border-4 shadow-lg flex items-center justify-center font-bold text-3xl ${isDarkMode ? 'bg-primary/20 text-primary border-primary/30' : 'bg-primary/10 text-primary border-primary/20'}`}
            >
              {user ? getInitials(user.name) : 'S'}
            </div>
            <div>
              <h2 className="text-2xl md:text-3xl font-black tracking-tight text-center md:text-left">
                {user?.name}
              </h2>
              <p
                className={`text-sm font-semibold mt-1 ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
              >
                {user?.prfId}
              </p>
            </div>
          </div>
          <h2 className="text-xl md:text-2xl font-black tracking-tight text-center md:text-left border-t pt-8 border-slate-200 dark:border-slate-800">
            Security Management
          </h2>

          <div className="space-y-6">
            <div className="space-y-3">
              <label
                className={`text-[10px] font-semibold uppercase tracking-wide ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
              >
                Update Security Password
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={`w-full rounded-2xl px-6 py-4 outline-none border-2 font-bold text-sm transition-all ${isDarkMode ? 'bg-slate-950 border-slate-700 text-white focus:border-primary' : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-primary'}`}
                placeholder="Enter minimum 4 digits"
              />
            </div>

            <button
              onClick={handleApplySettings}
              className="w-full bg-primary text-slate-950 py-5 rounded-[1.5rem] md:rounded-[2rem] font-semibold text-[11px] uppercase tracking-wide shadow-2xl shadow-primary/20 hover:brightness-110 active:scale-[0.98] transition-all mt-6"
            >
              Apply Profile Updates
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StudentSettings;
