import React from 'react';
import { Tag as AntTag } from 'antd';
import { Link } from 'react-router-dom';
import type { MinimalTag } from '../models/tag';

/** Tags de un movimiento; cada uno lleva a su resumen. Sin tags no muestra nada. */
export const TagList: React.FC<{ tags?: MinimalTag[] }> = ({ tags }) => {
  if (!tags?.length) return null;
  return (
    <div style={styles.list}>
      {tags.map((tag) => (
        <Link key={tag._id} to={`/tags/${tag._id}`}>
          <AntTag color={tag.color} style={styles.tag}>
            {tag.name}
          </AntTag>
        </Link>
      ))}
    </div>
  );
};

const styles = {
  list: {
    display: 'flex',
    flexWrap: 'wrap' as const,
    gap: '4px',
    marginTop: '4px',
  },
  tag: {
    margin: 0,
    cursor: 'pointer',
  },
};
