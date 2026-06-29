import { motion } from 'framer-motion';
import { Image, FileText, Code } from 'lucide-react';
import type { ElementType } from 'react';

const iconMap: Record<string, ElementType> = {
  image: Image,
  filetext: FileText,
  code: Code,
};

interface FeatureCardProps {
  icon: keyof typeof iconMap | ElementType;
  title: string;
  description: string;
  buttonText: string;
}

const FeatureCard = ({ icon, title, description, buttonText }: FeatureCardProps) => {
  const Icon = typeof icon === 'string' ? iconMap[icon] : icon;

  return (
    <motion.div
      whileHover={{ y: -5, boxShadow: '0 0 20px rgba(168, 85, 247, 0.2)' }}
      className="bg-brand-surface/50 border border-brand-border rounded-4xl p-6 text-left transition-colors"
    >
      <div className="flex justify-between items-start mb-4">
        <div className="w-10 h-10 bg-zinc-200 dark:bg-zinc-800/50 rounded-lg flex items-center justify-center border border-brand-border">
          <Icon className="w-5 h-5 text-brand-gray-light" />
        </div>
        <button className="bg-zinc-200 dark:bg-zinc-800 text-xs text-brand-gray-light px-3 py-1 rounded-full border border-brand-border">{buttonText}</button>
      </div>
      <h3 className="font-semibold text-brand-gray-light mb-1">{title}</h3>
      <p className="text-sm text-brand-gray">{description}</p>
    </motion.div>
  );
};

export default FeatureCard;
