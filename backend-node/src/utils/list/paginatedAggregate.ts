import { Aggregate, PipelineStage } from 'mongoose';
import { buildListMeta, ListMeta } from './listResponse';

/** Acumulador de `$group` (p. ej. `{ $sum: '$amount' }`) para un total del resumen. */
export type SummaryAccumulator = Record<string, unknown>;

export interface PaginatedAggregateOptions<S extends string> {
  /** Filtro del listado (normalmente el resultado de `buildListMatch`). */
  match: Record<string, unknown>;
  /** Etapas tras el `$match` que afectan a datos y totales (p. ej. `$lookup` + campos calculados). */
  prePipeline?: PipelineStage[];
  /** Etapas que solo se aplican a la página devuelta (p. ej. `$lookup` de nombres para mostrar). */
  dataPipeline?: PipelineStage.FacetPipelineStage[];
  /** Orden de la página. Se añade `_id` como desempate para que la paginación sea estable. */
  sort: Record<string, 1 | -1>;
  /** Totales calculados sobre todos los documentos filtrados, no solo la página. */
  summary?: Record<S, SummaryAccumulator>;
  page: number;
  limit: number;
  skip: number;
}

export interface PaginatedAggregateResult<T, S extends string> {
  data: T[];
  meta: ListMeta;
  summary: Record<S, number>;
}

/** Lo que devuelve el `$facet`: la página, el número de documentos y los totales. */
interface FacetResult<T> {
  data: T[];
  total: { count: number }[];
  summary?: Record<string, number>[];
}

/**
 * Ejecuta en un único aggregate la página, el total de documentos y los totales del resumen:
 * `$match → prePipeline → $facet { data, total, summary }`.
 * Los totales del resumen valen 0 cuando no hay documentos.
 */
export const paginatedAggregate = async <T, S extends string = never>(
  model: { aggregate: <R>(pipeline: PipelineStage[]) => Aggregate<R[]> },
  {
    match,
    prePipeline = [],
    dataPipeline = [],
    sort,
    summary = {} as Record<S, SummaryAccumulator>,
    page,
    limit,
    skip,
  }: PaginatedAggregateOptions<S>,
): Promise<PaginatedAggregateResult<T, S>> => {
  const summaryNames = Object.keys(summary) as S[];

  const facet: Record<string, PipelineStage.FacetPipelineStage[]> = {
    data: [{ $sort: { ...sort, _id: -1 } }, { $skip: skip }, { $limit: limit }, ...dataPipeline],
    total: [{ $count: 'count' }],
  };
  if (summaryNames.length > 0) {
    facet.summary = [{ $group: { _id: null, ...summary } }];
  }

  const [result] = await model.aggregate<FacetResult<T>>([
    { $match: match },
    ...prePipeline,
    { $facet: facet },
  ]);

  const total: number = result?.total[0]?.count ?? 0;
  const summaryValues = result?.summary?.[0] ?? {};

  return {
    data: result?.data ?? [],
    meta: buildListMeta(page, limit, total),
    summary: Object.fromEntries(
      summaryNames.map((name) => [name, summaryValues[name] ?? 0]),
    ) as Record<S, number>,
  };
};
