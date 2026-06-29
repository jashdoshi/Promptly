import { motion } from 'framer-motion';
import { Crown } from 'lucide-react';

const UpgradeCard = () => {
  return (
    <div className="bg-brand-surface/50 border border-brand-border rounded-2xl p-4 text-center transition-colors">
      <div className="flex justify-center mb-3">
        <div className="w-10 h-10 bg-zinc-200 dark:bg-zinc-800 rounded-full flex items-center justify-center border border-brand-border">
          <Crown className="w-5 h-5 text-brand-purple" />
        </div>
      </div>
      <h4 className="font-semibold text-brand-gray-light mb-1">Upgrade to premium</h4>
      <p className="text-xs text-brand-gray mb-4">Boost productivity with seamless automation and responsive AI.</p>
      <motion.button
        whileHover={{ scale: 1.05, backgroundColor: 'var(--brand-surface)' }}
        whileTap={{ scale: 0.95 }}
        className="w-full bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 rounded-lg py-2 text-sm font-semibold transition-colors text-brand-gray-light"
      >
        Upgrade
      </motion.button>
    </div>
  );
};

export default UpgradeCard;
