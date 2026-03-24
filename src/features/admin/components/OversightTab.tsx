import React from 'react';
import { useAppContext } from '../../../shared/context/AppContext';

interface OversightTabProps {
  isDarkMode: boolean;
  viewCourses: any[];
}

const OversightTab: React.FC<OversightTabProps> = ({ isDarkMode, viewCourses }) => {
  const { students, faculty, programs } = useAppContext();

  return (
    <div className="grid grid-cols-2 md:grid-cols-2 xl:grid-cols-4 gap-3 lg:gap-8">
      {[
        {
          label: 'Students',
          value: students.length,
          icon: 'school',
          color: 'glass-teal',
          glow: 'shadow-glass-teal/30',
        },
        {
          label: 'Faculty',
          value: faculty.length,
          icon: 'work_history',
          color: 'glass-violet',
          glow: 'shadow-glass-violet/30',
        },
        {
          label: 'Courses',
          value: viewCourses.length,
          icon: 'hub',
          color: 'glass-rose',
          glow: 'shadow-glass-rose/30',
        },
        {
          label: 'Programs',
          value: programs.length,
          icon: 'verified',
          color: 'primary',
          glow: 'shadow-primary/30',
        },
      ].map((stat) => (
        <div
          key={stat.label}
          className={`p-4 lg:p-8 rounded-2xl lg:rounded-glass-xl group transition-all duration-400 border relative overflow-hidden ${isDarkMode ? 'bg-slate-900/50 border-white/10 hover:border-white/20' : 'bg-white border-slate-200 shadow-sm hover:shadow-xl'} hover:-translate-y-1 lg:hover:-translate-y-2`}
        >
          <div
            className={`absolute top-0 right-0 w-20 lg:w-32 h-20 lg:h-32 bg-${stat.color}/5 rounded-full -mr-10 lg:-mr-16 -mt-10 lg:-mt-16 blur-2xl lg:blur-3xl group-hover:bg-${stat.color}/10 transition-all`}
          ></div>
          <div
            className={`flex items-center justify-center rounded-xl lg:rounded-2xl bg-${stat.color}/10 size-10 lg:size-16 text-${stat.color} border border-${stat.color}/20 mb-3 lg:mb-10 group-hover:scale-110 transition-transform ${stat.glow}`}
          >
            <span className="material-symbols-outlined text-xl lg:text-4xl">{stat.icon}</span>
          </div>
          <div className="relative z-10">
            <p
              className={`text-[9px] lg:text-[11px] font-black uppercase tracking-[0.15em] lg:tracking-[0.25em] ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
            >
              {stat.label}
            </p>
            <h3
              className={`text-2xl lg:text-5xl font-black mt-1 lg:mt-3 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
            >
              {stat.value}
            </h3>
          </div>
        </div>
      ))}
    </div>
  );
};

export default OversightTab;
