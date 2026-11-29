export type ArticleFrontMatter = {
  id: string;
  title: string;
  emoji: string;
};

export type Article = {
  id: string;
  body: string;
  title: string;
  emoji: string;
  publishedAt: Date;
};

export type ReviewFrontMatter = {
  id: string;
  title: string;
  description: string;
  jp_e_code: string;
  emoji: string;
  rating: number;
};

export type Review = {
  id: string;
  body: string;
  title: string;
  description: string;
  jp_e_code: string;
  emoji: string;
  rating: number;
  publishedAt: Date;
};
