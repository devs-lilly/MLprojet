import ArticleLayout from "../components/ArticleLayout";
import Content from "../content/domain.mdx";

export default function DomainArticle() {
  return (
    <ArticleLayout title="Reading a motor's vibration, sound and heat" meta="Article · about 8 minutes"
      lead="What the eight motor conditions are, what the five sensors record, and how a spectrum turns a wiggle into evidence.">
      <Content />
    </ArticleLayout>
  );
}
