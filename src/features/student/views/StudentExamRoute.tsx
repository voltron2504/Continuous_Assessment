import React, { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ExamInterface from '../../exam/components/ExamInterface';
import { useAppContext } from '../../../shared/context/AppContext';
import { useDeviceType } from '../../../shared/hooks/useDeviceType';

interface StudentExamRouteProps {
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

const StudentExamRoute: React.FC<StudentExamRouteProps> = ({ isDarkMode, onToggleTheme }) => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const deviceType = useDeviceType();
  const isMobile = deviceType === 'mobile';
  const isTablet = deviceType === 'tablet';

  const { user, assessments, activeAttemptsMap } = useAppContext();

  useEffect(() => {
    if (!id) {
      navigate('/student', { replace: true });
      return;
    }

    const assessment = assessments.find((item) => item.id === id);
    if (assessment && !assessment.published) {
      navigate('/student', { replace: true });
    }
  }, [assessments, id, navigate]);

  if (!user?.id || !id) return null;

  return (
    <ExamInterface
      isDarkMode={isDarkMode}
      onToggleTheme={onToggleTheme}
      examState={id}
      setExamState={(nextState) =>
        navigate(nextState ? `/student/exam/${nextState}` : '/student', { replace: true })
      }
      isMobile={isMobile}
      isTablet={isTablet}
      resumeAttempt={activeAttemptsMap[`${id}_${user.id}`] || null}
    />
  );
};

export default StudentExamRoute;
