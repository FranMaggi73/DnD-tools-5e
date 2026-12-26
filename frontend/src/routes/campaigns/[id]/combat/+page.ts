import { redirect } from '@sveltejs/kit';

// Combate pasó a ser la Mesa. Los enlaces guardados, los avisos viejos y las pestañas que se recargan siguen llegando.
export const load = ({ params, url }) => redirect(307, `/campaigns/${params.id}/mesa${url.search}`);
