import { motion } from 'framer-motion';
import { Image as ImageIcon, Sparkles, Link, SlidersHorizontal, Grid, ArrowUp } from 'lucide-react';
import FeatureCard from './FeatureCard';

const featureCards = [
  {
    icon: ImageIcon,
    title: 'Image Generator',
    description: 'Create high-quality images instantly from text.',
    buttonText: 'Create Image',
  },
  {
    icon: 'filetext',
    title: 'AI Presentation',
    description: 'Turn ideas into engaging, professional presentations.',
    buttonText: 'Make Slides',
  },
  {
    icon: 'code',
    title: 'Dev Assistant',
    description: 'Generate clean, production ready code in seconds.',
    buttonText: 'Generate Code',
  },
];

const Workspace = () => {
  return (
    <div className="flex-1 flex flex-col items-center justify-between text-center w-full max-w-4xl mx-auto">
      {/* Top Section */}
      <div className="flex flex-col items-center w-full">
        <h1 className="text-4xl md:text-5xl font-medium text-brand-gray-light mb-16 mt-12 transition-colors">Welcome Back, Jash!</h1>
      </div>

      {/* Bottom Section */}
      <div className="w-full mt-auto flex flex-col items-center gap-6">
        <div className="w-full relative">
          <div className="absolute inset-0 bg-brand-purple/50 rounded-4xl blur-lg -z-10 opacity-20"></div>
          <div className="relative flex flex-col w-full bg-brand-surface border border-brand-purple/30 rounded-4xl p-4 shadow-glow-purple min-h-[160px] md:min-h-[180px] transition-colors">
            <div className="flex-1 flex">
              <Sparkles className="w-5 h-5 text-brand-purple mr-4 flex-shrink-0 mt-1" />
              <textarea
                placeholder="Ask Anything..."
                className="flex-1 h-full bg-transparent text-brand-gray-light placeholder-brand-gray focus:outline-none resize-none"
              />
            </div>
            <div className="flex items-center justify-between mt-4">
              <div className="flex items-center gap-4 md:gap-6 text-sm text-brand-gray">
                  <button className="flex items-center gap-2 hover:text-brand-gray-light transition-colors"><Link className="w-4 h-4" /> Attach</button>
                  <button className="flex items-center gap-2 hover:text-brand-gray-light transition-colors"><SlidersHorizontal className="w-4 h-4" /> Settings</button>
                  <button className="flex items-center gap-2 hover:text-brand-gray-light transition-colors"><Grid className="w-4 h-4" /> Options</button>
              </div>
              <motion.button 
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                className="p-3 bg-brand-purple rounded-full text-white shadow-lg shadow-brand-purple/30">
                <ArrowUp className="w-5 h-5" />
              </motion.button>
            </div>
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full mt-4">
          {featureCards.map((card, i) => (
            <FeatureCard key={i} {...card} />
          ))}
        </div>
      </div>
    </div>
  );
};

export default Workspace;
