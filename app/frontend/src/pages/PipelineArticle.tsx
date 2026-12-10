import ArticleLayout from "../components/ArticleLayout";
import Content from "../content/pipeline.mdx";

export default function PipelineArticle() {
  return (
    <ArticleLayout title="How the pipeline was built, and what it found" meta="Article · about 10 minutes"
      lead="From raw recordings to a fair test, with interactive demos of windowing, leakage and label masking, and an honest account of the semi-supervised results.">
      <Content />
    </ArticleLayout>
  );
}
