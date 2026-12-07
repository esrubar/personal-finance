import { Button, Result } from 'antd';
import { Link } from 'react-router-dom';

export const NotFoundPage = () => (
  <Result
    status="404"
    title="404"
    subTitle="La página que buscas no existe."
    extra={
      <Link to="/overview">
        <Button type="primary">Volver al resumen</Button>
      </Link>
    }
  />
);
