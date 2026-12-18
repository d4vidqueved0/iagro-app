import { Redirect } from 'expo-router';

/**
 * Sin sesión, la ruta raíz `/` solo existe en `(app)/index`, que está protegida.
 * Este índice evita "Unmatched Route" al abrir la app y lleva al login.
 */
export default function AuthIndex() {
  return <Redirect href="/login" />;
}
