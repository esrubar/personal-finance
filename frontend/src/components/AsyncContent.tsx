import React from 'react';
import { Skeleton, Typography } from 'antd';

interface AsyncContentProps {
  loading: boolean;
  error: Error | null;
  /** Filas del esqueleto mientras carga. */
  rows?: number;
  children: React.ReactNode;
}

/**
 * Muestra un esqueleto mientras carga y un texto neutro si ha fallado, para no enseñar datos
 * provisionales (ceros o los de una petición anterior). El aviso del error lo pinta la página.
 */
export const AsyncContent: React.FC<AsyncContentProps> = ({
  loading,
  error,
  rows = 3,
  children,
}) => {
  if (loading) return <Skeleton active title={false} paragraph={{ rows }} />;
  if (error) return <Typography.Text type="secondary">No disponible</Typography.Text>;
  return <>{children}</>;
};
