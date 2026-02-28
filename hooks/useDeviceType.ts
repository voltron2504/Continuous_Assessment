import { useState, useEffect } from 'react';

type DeviceType = 'mobile' | 'tablet' | 'desktop';

export const useDeviceType = (): DeviceType => {
    const [deviceType, setDeviceType] = useState<DeviceType>('desktop');

    useEffect(() => {
        const checkDeviceType = () => {
            const width = window.innerWidth;
            if (width <= 767) {
                setDeviceType('mobile');
            } else if (width >= 768 && width <= 1023) {
                setDeviceType('tablet');
            } else {
                setDeviceType('desktop');
            }
        };

        // Initial check
        checkDeviceType();

        // Debounced resize listener for performance
        let timeoutId: number;
        const handleResize = () => {
            if (timeoutId) {
                window.clearTimeout(timeoutId);
            }
            timeoutId = window.setTimeout(checkDeviceType, 150);
        };

        window.addEventListener('resize', handleResize);

        // Check orientation change as well
        window.addEventListener('orientationchange', checkDeviceType);

        return () => {
            window.removeEventListener('resize', handleResize);
            window.removeEventListener('orientationchange', checkDeviceType);
            if (timeoutId) {
                window.clearTimeout(timeoutId);
            }
        };
    }, []);

    return deviceType;
};
