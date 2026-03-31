import React from 'react';
import { useStudentUIStore } from '../../../store/studentUIStore';
import StudentLayout from './StudentLayout';
import StudentWelcomeScreen from './StudentWelcomeScreen';
import StudentMaterials from './StudentMaterials';
import StudentTests from './StudentTests';
import StudentAssignments from './StudentAssignments';
import StudentDiagrams from './StudentDiagrams';
import StudentGrades from './StudentGrades';
import MessagingPanel from '../shared/MessagingPanel';
import ProfilePage from '../shared/ProfilePage';
import { ErrorBoundary } from '../../shared/ErrorBoundary';

const ComingSoon = ({ label }) => (
  <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
    <div className="w-16 h-16 rounded-2xl bg-emerald-50 flex items-center justify-center">
      <span className="text-2xl">🚧</span>
    </div>
    <h2 className="text-xl font-black text-surface-700 italic">{label}</h2>
    <p className="text-sm text-surface-400 max-w-xs">This section is coming in a future phase.</p>
  </div>
);

export default function StudentDashboard() {
  const activeSection = useStudentUIStore(s => s.activeSection);

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':   return <StudentWelcomeScreen />;
      case 'my-courses':  return <ComingSoon label="My Courses" />;
      case 'assignments': return <StudentAssignments />;
      case 'tests':       return <StudentTests />;
      case 'materials':   return <StudentMaterials />;
      case 'diagrams':    return <StudentDiagrams />;
      case 'grades':      return <StudentGrades />;
      case 'messages':    return <MessagingPanel />;
      case 'profile':     return <ProfilePage />;
      default:            return <StudentWelcomeScreen />;
    }
  };

  return (
    <StudentLayout>
      <ErrorBoundary key={activeSection}>
        {renderSection()}
      </ErrorBoundary>
    </StudentLayout>
  );
}
