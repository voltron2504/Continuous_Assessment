import React from 'react';

export interface NavItem {
    id: string;
    label: string;
    icon: string;
    onClick?: () => void;
    color?: string;
}

interface BottomNavProps {
    items: NavItem[];
    activeItemId: string;
    onItemSelect: (id: string) => void;
    isDarkMode: boolean;
}

const BottomNav: React.FC<BottomNavProps> = ({ items, activeItemId, onItemSelect, isDarkMode }) => {
    // If there are less than 2 items, don't show the nav
    if (!items || items.length < 2) return null;

    return (
        <div className="fixed bottom-0 left-0 right-0 z-[100] pb-[env(safe-area-inset-bottom,16px)] pt-2 px-4 pointer-events-none animate-in slide-in-from-bottom-20 duration-500">
            <div
                className={`mx-auto max-w-sm w-full flex items-center justify-center p-2 rounded-[2rem] pointer-events-auto transition-all shadow-2xl backdrop-blur-xl border
          ${isDarkMode
                        ? 'bg-slate-900/80 border-slate-800/50 shadow-black/50'
                        : 'bg-white/80 border-white/50 shadow-slate-300/50'
                    }`}
            >
                <div className="flex items-center justify-around w-full gap-1">
                    {items.map((item) => {
                        const isActive = activeItemId === item.id;

                        return (
                            <button
                                key={item.id}
                                onClick={() => {
                                    if (item.onClick) item.onClick();
                                    onItemSelect(item.id);
                                }}
                                className={`group relative flex flex-col items-center justify-center w-full min-w-[64px] h-[56px] rounded-[1.5rem] transition-all duration-300 select-none touch-manipulation
                  ${isActive
                                        ? (isDarkMode ? 'bg-primary/20 scale-100' : 'bg-primary/10 scale-100')
                                        : 'bg-transparent scale-95 hover:scale-100'
                                    }`}
                            >
                                {/* Active Indicator Blob */}
                                {isActive && (
                                    <div className="absolute inset-0 bg-primary/10 dark:bg-primary/20 rounded-[1.5rem] -z-10 animate-in zoom-in duration-300" />
                                )}

                                <div
                                    className={`flex flex-col items-center justify-center gap-1 transition-all duration-300
                    ${isActive ? '-translate-y-0.5' : 'translate-y-0.5'}
                  `}
                                >
                                    <span
                                        className={`material-symbols-outlined text-[22px] transition-all duration-300
                      ${isActive
                                                ? (item.color || 'text-primary')
                                                : isDarkMode ? (item.color || 'text-slate-400 group-hover:text-slate-200') : (item.color || 'text-slate-500 group-hover:text-slate-700')
                                            }
                      ${isActive ? 'font-black scale-110 drop-shadow-[0_2px_4px_rgba(0,0,0,0.1)]' : 'font-normal hover:scale-105'}`}
                                        style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
                                    >
                                        {item.icon}
                                    </span>

                                    {/* Label - Only shown if active or if space permits (could conditionally hide on very small screens) */}
                                    <span
                                        className={`text-[9px] font-black uppercase tracking-widest transition-all duration-300
                      ${isActive
                                                ? 'opacity-100 translate-y-0 ' + (item.color || 'text-primary')
                                                : 'opacity-0 translate-y-2 ' + (item.color || (isDarkMode ? 'text-slate-400' : 'text-slate-500'))
                                            }
                    `}
                                        style={{ position: isActive ? 'relative' : 'absolute', bottom: isActive ? 'auto' : '4px' }}
                                    >
                                        {item.label}
                                    </span>
                                </div>

                                {isActive && (
                                    <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-8 h-1 bg-primary rounded-full shadow-[0_0_8px_rgba(52,211,153,0.5)] animate-in fade-in slide-in-from-top-1 duration-300" />
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default BottomNav;
