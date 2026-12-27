import { createContext, useContext } from 'react';

// Standalone tools and dialogs outside a retained panel are visible by default.
export const LabVisibility = createContext(true);
export const useLabVisible = () => useContext(LabVisibility);
