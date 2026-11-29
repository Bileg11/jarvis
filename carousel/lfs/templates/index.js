import cover from './cover.js';
import tips from './tips.js';
import checklist from './checklist.js';
import pkg from './package.js';
import review from './review.js';
import cta from './cta.js';

export const LFS_TEMPLATES = {
  lfs_cover: cover,
  lfs_tips: tips,
  lfs_checklist: checklist,
  lfs_package: pkg,
  lfs_review: review,
  lfs_cta: cta,
};

export const LFS_TEMPLATE_NAMES = Object.keys(LFS_TEMPLATES);
