import React from 'react';
import { useGuideUIStore } from '../../../store/guideUIStore';
import GuideLayout from './GuideLayout';
import GuideWelcomeScreen from './GuideWelcomeScreen';
import MyCourses from './MyCourses';
import ManageMaterial from './ManageMaterial';
import ManageTests from './ManageTests';
import ManageAssignments from './ManageAssignments';
import ManageDiagramEvaluation from './ManageDiagramEvaluation';
import StudentPerformanceDashboard from './StudentPerformanceDashboard';
import MessagingPanel from '../shared/MessagingPanel';
import ProfilePage from '../shared/ProfilePage';
import { ErrorBoundary } from '../../shared/ErrorBoundary';

// Placeholder section
const ComingSoon = ({ label }) => (
  <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
    <div className="w-16 h-16 rounded-2xl bg-primary-50 flex items-center justify-center">
      <span className="text-2xl">🚧</span>
    </div>
    <h2 className="text-xl font-black text-surface-700 italic">{label}</h2>
    <p className="text-sm text-surface-400 max-w-xs">This section is coming in a future phase.</p>
  </div>
);

export default function GuideDashboard() {
  const activeSection = useGuideUIStore(s => s.activeSection);

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':    return <GuideWelcomeScreen />;
      case 'my-courses':   return <MyCourses />;
      case 'assignments':  return <ManageAssignments />;
      case 'materials':    return <ManageMaterial />;
      case 'tests':        return <ManageTests />;
      case 'proctor':      return <ManageTests proctorOnly />;
      case 'diagram-eval': return <ManageDiagramEvaluation />;
      case 'performance':  return <StudentPerformanceDashboard />;
      case 'messages':     return <MessagingPanel />;
      case 'profile':      return <ProfilePage />;
      default:             return <GuideWelcomeScreen />;
    }
  };

  return (
    <GuideLayout>
      <ErrorBoundary key={activeSection}>
        {renderSection()}
      </ErrorBoundary>
    </GuideLayout>
  );
}
