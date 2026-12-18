import { createContext, useContext } from 'react';
import type { Role } from './types';

export const RoleContext = createContext<{ role: Role; email: string }>({ role: 'helper', email: '' });
export const useRole = () => useContext(RoleContext);
